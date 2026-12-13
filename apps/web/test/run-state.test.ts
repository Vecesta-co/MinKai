import { describe, expect, it } from 'vitest';
import {
  canvasNodeEventSchema,
  canvasRunReducer,
  compactNodeError,
  countNodeStates,
  initialRunState,
  isTerminal,
  mapNodeStatus,
  runSummary,
  runToolbarFlags,
  type CanvasNodeEvent,
  type CanvasRunState,
} from '../src/components/canvas/run-state';

function started(nodeIds = ['prompt', 'model', 'output']): CanvasRunState {
  return canvasRunReducer(initialRunState(), {
    type: 'start',
    runId: 'run-1',
    nodeIds,
  });
}

function event(overrides: Partial<CanvasNodeEvent> = {}): CanvasNodeEvent {
  return { runId: 'run-1', nodeId: 'model', status: 'running', ...overrides };
}

function send(state: CanvasRunState, overrides: Partial<CanvasNodeEvent> = {}): CanvasRunState {
  return canvasRunReducer(state, { type: 'event', event: event(overrides) });
}

describe('canvasRunReducer', () => {
  it('starts every node queued and keeps the run live until all are terminal', () => {
    const state = started();
    expect(state.lifecycle).toBe('running');
    expect(state.runId).toBe('run-1');
    expect(state.nodes).toEqual({ prompt: 'queued', model: 'queued', output: 'queued' });

    const running = send(state, { nodeId: 'model', status: 'running' });
    expect(running.lifecycle).toBe('running');
    expect(running.nodes.model).toBe('running');

    const done = send(send(running, { nodeId: 'model', status: 'succeeded' }), {
      nodeId: 'prompt',
      status: 'cached',
    });
    expect(done.lifecycle).toBe('running');

    const finished = send(done, { nodeId: 'output', status: 'succeeded' });
    expect(finished.lifecycle).toBe('completed');
    expect(finished.nodes).toEqual({ prompt: 'success', model: 'success', output: 'success' });
    expect(runSummary(finished)).toBe('3/3 succeeded');
  });

  it('maps every server status into a node state', () => {
    expect(mapNodeStatus('pending')).toBe('queued');
    expect(mapNodeStatus('running')).toBe('running');
    expect(mapNodeStatus('cached')).toBe('success');
    expect(mapNodeStatus('succeeded')).toBe('success');
    expect(mapNodeStatus('failed')).toBe('failed');
    expect(mapNodeStatus('skipped')).toBe('skipped');
    expect(mapNodeStatus('canceled')).toBe('canceled');
  });

  it('propagates failure to skipped downstream nodes and remembers the error', () => {
    let state = started();
    state = send(state, { nodeId: 'prompt', status: 'succeeded' });
    state = send(state, { nodeId: 'model', status: 'failed', error: 'Provider returned 502' });
    state = send(state, { nodeId: 'output', status: 'skipped' });

    expect(state.lifecycle).toBe('failed');
    expect(state.nodes.model).toBe('failed');
    expect(state.nodes.output).toBe('skipped');
    expect(state.errors.model).toBe('Provider returned 502');
    expect(runSummary(state)).toContain('1/3 succeeded');
    expect(runSummary(state)).toContain('1 failed');
    expect(runSummary(state)).toContain('1 skipped');
  });

  it('cancels mid-run even if the SSE terminal frames arrive out of order', () => {
    let state = started();
    state = send(state, { nodeId: 'prompt', status: 'succeeded' });
    state = send(state, { nodeId: 'model', status: 'running' });
    state = canvasRunReducer(state, { type: 'cancel-requested' });

    expect(state.cancelRequested).toBe(true);
    expect(state.lifecycle).toBe('running');

    state = send(state, { nodeId: 'model', status: 'canceled' });
    state = send(state, { nodeId: 'output', status: 'canceled' });

    expect(state.lifecycle).toBe('cancelled');
    expect(state.nodes.model).toBe('canceled');
    expect(state.nodes.output).toBe('canceled');
    expect(runSummary(state)).toContain('Run cancelled');
    expect(runSummary(state)).toContain('2 canceled');
  });

  it('keeps user cancellation distinct from an upstream skip', () => {
    let skipped = started();
    skipped = send(skipped, { nodeId: 'prompt', status: 'failed', error: 'boom' });
    skipped = send(skipped, { nodeId: 'model', status: 'skipped' });

    let canceled = started();
    canceled = send(canceled, { nodeId: 'model', status: 'canceled' });

    expect(skipped.nodes.model).toBe('skipped');
    expect(canceled.nodes.model).toBe('canceled');
    expect(isTerminal('skipped')).toBe(true);
    expect(isTerminal('canceled')).toBe(true);
    expect(runSummary(canceled)).not.toContain('skipped');
  });

  it('ignores node events from another run (a different job stream)', () => {
    const state = started();
    const untouched = canvasRunReducer(state, {
      type: 'event',
      event: event({ runId: 'run-other', nodeId: 'model', status: 'failed' }),
    });
    expect(untouched).toBe(state);
  });

  it('is replay-safe: duplicate and stale frames are no-ops', () => {
    let state = started();
    state = send(state, { nodeId: 'model', status: 'running' });
    state = send(state, { nodeId: 'model', status: 'succeeded' });

    const duplicate = canvasRunReducer(state, {
      type: 'event',
      event: event({ nodeId: 'model', status: 'succeeded' }),
    });
    expect(duplicate).toBe(state);

    const stale = canvasRunReducer(state, {
      type: 'event',
      event: event({ nodeId: 'model', status: 'running' }),
    });
    expect(stale).toBe(state);

    const queuedReplay = canvasRunReducer(state, {
      type: 'event',
      event: event({ nodeId: 'model', status: 'pending' }),
    });
    expect(queuedReplay).toBe(state);
  });

  it('reconciles an authoritative finished result from the completion event or GET', () => {
    let state = started();
    state = send(state, { nodeId: 'prompt', status: 'succeeded' });
    state = canvasRunReducer(state, {
      type: 'finish',
      result: {
        runId: 'run-1',
        status: 'succeeded',
        statuses: { prompt: 'succeeded', model: 'cached', output: 'succeeded' },
        values: {},
        errors: {},
      },
    });

    expect(state.lifecycle).toBe('completed');
    expect(state.nodes).toEqual({ prompt: 'success', model: 'success', output: 'success' });
  });

  it('treats a repeated run-complete result as a no-op', () => {
    const result = {
      runId: 'run-1',
      status: 'succeeded' as const,
      statuses: {
        prompt: 'succeeded' as const,
        model: 'cached' as const,
        output: 'succeeded' as const,
      },
      values: {},
      errors: {},
    };
    const once = canvasRunReducer(started(), { type: 'finish', result });
    const twice = canvasRunReducer(once, { type: 'finish', result });
    expect(twice).toBe(once);
  });

  it('resets and records a start failure without leaving run flags enabled', () => {
    const failed = canvasRunReducer(initialRunState(), {
      type: 'start-failed',
      message: 'Graph has a cycle.',
    });
    expect(failed.lifecycle).toBe('failed');
    expect(failed.lastError).toBe('Graph has a cycle.');
    expect(runSummary(failed)).toContain('Graph has a cycle.');

    const reset = canvasRunReducer(failed, { type: 'reset' });
    expect(reset).toEqual(initialRunState());
  });

  it('derives toolbar enablement from lifecycle, graph and selection', () => {
    expect(runToolbarFlags(initialRunState(), { nodeCount: 0, selectedCount: 0 })).toEqual({
      runAll: false,
      runSelected: false,
      cancel: false,
    });

    const running = started();
    expect(runToolbarFlags(running, { nodeCount: 3, selectedCount: 0 })).toEqual({
      runAll: false,
      runSelected: false,
      cancel: true,
    });

    expect(runToolbarFlags(running, { nodeCount: 3, selectedCount: 2 })).toEqual({
      runAll: false,
      runSelected: false,
      cancel: true,
    });

    const completed = send(
      send(send(running, { status: 'succeeded', nodeId: 'prompt' }), {
        status: 'succeeded',
        nodeId: 'model',
      }),
      { status: 'succeeded', nodeId: 'output' },
    );
    expect(completed.lifecycle).toBe('completed');
    expect(runToolbarFlags(completed, { nodeCount: 3, selectedCount: 2 })).toEqual({
      runAll: true,
      runSelected: true,
      cancel: false,
    });
  });

  it('counts skipped nodes separately from successes', () => {
    let state = started(['prompt', 'model', 'other']);
    state = send(state, { nodeId: 'prompt', status: 'succeeded' });
    state = send(state, { nodeId: 'model', status: 'succeeded' });
    state = send(state, { nodeId: 'other', status: 'skipped' });
    expect(countNodeStates(state)).toEqual({
      total: 3,
      queued: 0,
      running: 0,
      success: 2,
      failed: 0,
      skipped: 1,
      canceled: 0,
      terminal: 3,
    });
    expect(runSummary(state)).toBe('2/3 succeeded · 1 skipped');
  });

  it('validates stream frames and rejects unknown fields', () => {
    expect(canvasNodeEventSchema.safeParse(event()).success).toBe(true);
    expect(canvasNodeEventSchema.safeParse({ ...event(), extra: true }).success).toBe(false);
    expect(canvasNodeEventSchema.safeParse({ ...event(), status: 'idle' }).success).toBe(false);
  });

  it('keeps failed-node tooltips to the first non-stack line', () => {
    expect(compactNodeError('Provider failed.\n    at run (runner.ts:10)')).toBe(
      'Provider failed.',
    );
    expect(compactNodeError('x'.repeat(200))).toHaveLength(160);
  });
});
