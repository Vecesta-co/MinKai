import { randomUUID } from 'node:crypto';
import type { CanvasGraph } from '@minkai/shared';
import type { ExecutionPlan } from '@minkai/workflows';
import { executeNode } from './execute-node.js';
import {
  CanceledError,
  type CanvasNodeEvent,
  type NodeStatus,
  type NodeValue,
  type RunOptions,
  type RunResult,
  type RunnerDeps,
  type RunStatus,
} from './types.js';

interface RunState {
  aborted: boolean;
  jobs: Set<string>;
}

const BLOCKED: readonly NodeStatus[] = ['failed', 'skipped', 'canceled'];

// Completed runs are kept for polling/inspection; cap them so a long-lived
// server does not accumulate every run's node values forever.
const MAX_RESULTS = 100;

// Selected nodes plus everything they depend on; a "run selected" never touches
// unrelated branches.
function ancestors(plan: ExecutionPlan, selected: readonly string[]): Set<string> {
  const closure = new Set(selected);
  const stack = [...selected];
  while (stack.length > 0) {
    const id = stack.pop();
    if (id === undefined) continue;
    for (const feed of plan.inputs[id] ?? []) {
      if (!closure.has(feed.source)) {
        closure.add(feed.source);
        stack.push(feed.source);
      }
    }
  }
  return closure;
}

// Walks the compiler's topological waves, running each wave's nodes in parallel.
// A node whose upstream failed/skipped/canceled is itself skipped, so a partial
// failure never leaves downstream nodes hung.
export class CanvasRunner {
  private readonly runs = new Map<string, RunState>();
  private readonly results = new Map<string, RunResult>();

  constructor(private readonly deps: RunnerDeps) {}

  getResult(runId: string): RunResult | undefined {
    return this.results.get(runId);
  }

  cancel(runId: string): boolean {
    const state = this.runs.get(runId);
    if (!state) return false;
    state.aborted = true;
    for (const jobId of state.jobs) void this.deps.cancelJob(jobId).catch(() => undefined);
    return true;
  }

  async run(graph: CanvasGraph, plan: ExecutionPlan, options: RunOptions = {}): Promise<RunResult> {
    const runId = options.runId ?? randomUUID();
    const state: RunState = { aborted: false, jobs: new Set() };
    this.runs.set(runId, state);
    const nodes = new Map(graph.nodes.map((node) => [node.id, node]));
    const statuses: Record<string, NodeStatus> = {};
    const values: Record<string, NodeValue> = {};
    const errors: Record<string, string> = {};
    const forced = new Set(options.selected ?? []);
    const closure = options.selected ? ancestors(plan, options.selected) : null;
    const cancelled = (): boolean => state.aborted;
    const projectId = options.projectId ?? null;

    const emit = (
      nodeId: string,
      status: NodeStatus,
      extra: Partial<CanvasNodeEvent> = {},
    ): void => {
      statuses[nodeId] = status;
      this.deps.emit({ runId, nodeId, status, ...extra });
    };

    try {
      for (const wave of plan.waves) {
        await Promise.all(
          wave.map(async (id) => {
            const node = nodes.get(id);
            if (!node) return;
            if (cancelled()) return emit(id, 'canceled');
            if (closure && !closure.has(id)) return emit(id, 'skipped');
            const feeds = plan.inputs[id] ?? [];
            if (feeds.some((feed) => BLOCKED.includes(statuses[feed.source] ?? 'pending')))
              return emit(id, 'skipped');
            const inputs: Record<string, NodeValue> = {};
            for (const feed of feeds) {
              const value = values[feed.source];
              if (value) inputs[feed.port] = value;
            }
            const key = plan.keys[id] ?? id;
            if (!forced.has(id)) {
              const cached = await this.deps.cache.get(key);
              if (cached) {
                values[id] = cached;
                return emit(id, 'cached', { value: cached });
              }
            }
            emit(id, 'running');
            try {
              const value = await executeNode(node, inputs, this.deps, {
                cancelled,
                onJob: (jobId) => {
                  state.jobs.add(jobId);
                  this.deps.emit({ runId, nodeId: id, status: 'running', jobId });
                },
                projectId,
              });
              values[id] = value;
              await this.deps.cache.set(key, value);
              emit(id, 'succeeded', { value });
            } catch (error) {
              if (error instanceof CanceledError || cancelled()) return emit(id, 'canceled');
              const message = error instanceof Error ? error.message : 'Node failed.';
              errors[id] = message;
              emit(id, 'failed', { error: message });
            }
          }),
        );
      }
    } finally {
      this.runs.delete(runId);
    }

    const status: RunStatus = state.aborted
      ? 'canceled'
      : Object.values(statuses).includes('failed')
        ? 'failed'
        : 'succeeded';
    const result: RunResult = { runId, status, statuses, values, errors };
    this.results.set(runId, result);
    if (this.results.size > MAX_RESULTS) {
      const oldest = this.results.keys().next().value;
      if (oldest !== undefined) this.results.delete(oldest);
    }
    this.deps.emitComplete?.(result);
    return result;
  }
}
