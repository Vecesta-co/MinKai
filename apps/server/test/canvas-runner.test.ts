import { afterEach, describe, expect, it, vi } from 'vitest';
import { graphV2Schema, type CanvasGraph, type GraphEdge, type GraphNode } from '@minkai/shared';
import { compileGraph } from '@minkai/workflows';
import { MemoryCache } from '../src/canvas/cache.js';
import { CanvasRunner } from '../src/canvas/runner.js';
import type { CanvasNodeEvent, RunResult, RunnerDeps } from '../src/canvas/types.js';
import { getJobRow, toJob } from '../src/jobs/queue.js';
import { cleanupHarness, makeHarness, type Harness } from './fixtures/engine-harness.js';

afterEach(cleanupHarness);

const PARAMS = { width: 64, height: 64, steps: 4, guidance: 7 };

const prompt = (id: string, text = 'a quiet harbor'): GraphNode => ({
  id,
  type: 'prompt',
  position: { x: 0, y: 0 },
  data: { text },
});
const model = (id: string, data: Record<string, unknown> = {}): GraphNode => ({
  id,
  type: 'model',
  position: { x: 0, y: 0 },
  data: { modelId: 'sd-1.5', params: PARAMS, ...data },
});
const output = (id: string): GraphNode => ({
  id,
  type: 'output',
  position: { x: 0, y: 0 },
  data: {},
});
const edge = (
  id: string,
  source: string,
  sourcePort: string,
  target: string,
  targetPort: string,
): GraphEdge => ({ id, source, sourcePort, target, targetPort });

function build(nodes: GraphNode[], edges: GraphEdge[]): CanvasGraph {
  return graphV2Schema.parse({ version: 2, nodes, edges });
}

const chain = (): CanvasGraph =>
  build(
    [prompt('p'), model('m'), output('o')],
    [edge('e1', 'p', 'text', 'm', 'prompt'), edge('e2', 'm', 'result', 'o', 'image')],
  );

// Two branches sharing a prompt, merged into one output node (two feeds).
const merge = (): CanvasGraph =>
  build(
    [prompt('p'), model('m1'), model('m2'), output('o')],
    [
      edge('e1', 'p', 'text', 'm1', 'prompt'),
      edge('e2', 'p', 'text', 'm2', 'prompt'),
      edge('e3', 'm1', 'result', 'o', 'image'),
      edge('e4', 'm2', 'result', 'o', 'image'),
    ],
  );

function runnerFor(
  h: Harness,
  overrides: Partial<RunnerDeps> = {},
): {
  runner: CanvasRunner;
  events: CanvasNodeEvent[];
  completes: RunResult[];
  counter: { jobs: number };
} {
  const events: CanvasNodeEvent[] = [];
  const completes: RunResult[] = [];
  const counter = { jobs: 0 };
  const deps: RunnerDeps = {
    createJob: async (body) => {
      counter.jobs += 1;
      return h.engine.createJob(body);
    },
    getJob: async (id) => {
      const row = await getJobRow(h.db, id);
      return row ? toJob(row) : null;
    },
    cancelJob: async (id) => {
      await h.engine.cancelJob(id);
    },
    assetsForJob: async (jobId) => (await h.assets.listByJob(jobId)).map((asset) => asset.id),
    enhance: async (text) => `enhanced:${text}`,
    cache: new MemoryCache(),
    emit: (event) => events.push(event),
    emitComplete: (result) => completes.push(result),
    // Drive the engine deterministically: each poll advances the fake clock and
    // ticks the queue, exactly as the production interval would. The real timer
    // yield keeps the event loop free so vi.waitFor/testTimeout can fire even
    // when a job is deliberately slow (the cancel test).
    sleep: async (ms) => {
      h.advance(ms);
      await h.engine.tick();
      await new Promise((resolve) => setTimeout(resolve, 0));
    },
    now: () => Date.now(),
    pollMs: 60,
    ...overrides,
  };
  return { runner: new CanvasRunner(deps), events, completes, counter };
}

describe('CanvasRunner over the real job engine', () => {
  it('runs a chain end to end and emits per-node status', async () => {
    const h = await makeHarness({ latencyMs: 50 });
    const { runner, events, completes, counter } = runnerFor(h);
    const graph = chain();
    const result = await runner.run(graph, compileGraph(graph));
    expect(result.status).toBe('succeeded');
    expect(result.statuses).toMatchObject({ p: 'succeeded', m: 'succeeded', o: 'succeeded' });
    expect(result.values.o?.assetIds).toHaveLength(1);
    expect(counter.jobs).toBe(1);
    const mEvents = events.filter((e) => e.nodeId === 'm').map((e) => e.status);
    expect(mEvents).toContain('running');
    expect(mEvents).toContain('succeeded');
    // The one terminal broadcast matches the stored result exactly, so the SSE
    // consumer can dispatch it as an authoritative finish.
    expect(completes).toEqual([result]);
    expect(Object.keys(completes[0] ?? {}).sort()).toEqual([
      'errors',
      'runId',
      'status',
      'statuses',
      'values',
    ]);
  });

  it('caches unchanged nodes so a second run queues no jobs', async () => {
    const h = await makeHarness({ latencyMs: 50 });
    const { runner, counter } = runnerFor(h);
    const graph = chain();
    await runner.run(graph, compileGraph(graph));
    const second = await runner.run(graph, compileGraph(graph));
    expect(counter.jobs).toBe(1);
    expect(second.statuses).toMatchObject({ p: 'cached', m: 'cached', o: 'cached' });
  });

  it('re-runs downstream nodes when the prompt changes', async () => {
    const h = await makeHarness({ latencyMs: 50 });
    const { runner, counter } = runnerFor(h);
    await runner.run(chain(), compileGraph(chain()));
    const changed = build(
      [prompt('p', 'a stormy sea'), model('m'), output('o')],
      [edge('e1', 'p', 'text', 'm', 'prompt'), edge('e2', 'm', 'result', 'o', 'image')],
    );
    const result = await runner.run(changed, compileGraph(changed));
    expect(counter.jobs).toBe(2);
    expect(result.statuses.m).toBe('succeeded');
  });

  it('only re-runs the changed branch of a merge, not the untouched one', async () => {
    const h = await makeHarness({ latencyMs: 50, concurrency: { 'mock-local': 2 } });
    const { runner, counter } = runnerFor(h);
    await runner.run(merge(), compileGraph(merge()));
    expect(counter.jobs).toBe(2);
    const changed = build(
      [prompt('p'), model('m1', { params: { ...PARAMS, steps: 8 } }), model('m2'), output('o')],
      [
        edge('e1', 'p', 'text', 'm1', 'prompt'),
        edge('e2', 'p', 'text', 'm2', 'prompt'),
        edge('e3', 'm1', 'result', 'o', 'image'),
        edge('e4', 'm2', 'result', 'o', 'image'),
      ],
    );
    const result = await runner.run(changed, compileGraph(changed));
    expect(counter.jobs).toBe(3);
    expect(result.statuses).toMatchObject({
      p: 'cached',
      m2: 'cached',
      m1: 'succeeded',
      o: 'succeeded',
    });
  });

  it('skips downstream nodes when a generation fails', async () => {
    const h = await makeHarness({
      latencyMs: 10,
      maxAttempts: 1,
      failRun: { code: 'provider-down', count: 99 },
    });
    const { runner, completes } = runnerFor(h);
    const graph = chain();
    const result = await runner.run(graph, compileGraph(graph));
    expect(result.status).toBe('failed');
    expect(result.statuses.m).toBe('failed');
    expect(result.statuses.o).toBe('skipped');
    expect(result.errors.m).toMatch(/Mock run failure/);
    expect(completes).toEqual([result]);
  });

  it('cancels a running graph and its child job', async () => {
    const h = await makeHarness({ latencyMs: 100000 });
    const { runner, completes, counter } = runnerFor(h);
    const graph = chain();
    const promise = runner.run(graph, compileGraph(graph), { runId: 'run-1' });
    await vi.waitFor(() => expect(counter.jobs).toBe(1));
    expect(runner.cancel('run-1')).toBe(true);
    const result = await promise;
    expect(result.status).toBe('canceled');
    expect(result.statuses.m).toBe('canceled');
    expect(completes).toEqual([result]);
  });

  it('run selected skips unrelated branches', async () => {
    const h = await makeHarness({ latencyMs: 50, concurrency: { 'mock-local': 2 } });
    const { runner, counter } = runnerFor(h);
    const graph = merge();
    const result = await runner.run(graph, compileGraph(graph), { selected: ['m1'] });
    expect(counter.jobs).toBe(1);
    expect(result.statuses).toMatchObject({
      p: 'succeeded',
      m1: 'succeeded',
      m2: 'skipped',
      o: 'skipped',
    });
  });

  it('run selected forces the selected node to re-run even when cached', async () => {
    const h = await makeHarness({ latencyMs: 50 });
    const { runner, counter } = runnerFor(h);
    const graph = chain();
    await runner.run(graph, compileGraph(graph));
    const result = await runner.run(graph, compileGraph(graph), { selected: ['o'] });
    expect(counter.jobs).toBe(1);
    expect(result.statuses).toMatchObject({ p: 'cached', m: 'cached', o: 'succeeded' });
  });
});
