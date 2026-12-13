import {
  appNodeStatusSchema,
  appNodeValueSchema,
  appRunResultSchema,
  type AppRunResult,
} from '@minkai/shared';
import { z } from 'zod';

// The server's canvas stream name is `canvas-node`; the payload is this shape.
// Reuse the shared run-status enum so a new server status cannot silently drift
// into the editor.
export const canvasNodeEventSchema = z
  .object({
    runId: z.string().min(1),
    nodeId: z.string().min(1),
    status: appNodeStatusSchema,
    error: z.string().optional(),
    value: appNodeValueSchema.optional(),
    jobId: z.string().min(1).optional(),
  })
  .strict();
export type CanvasNodeEvent = z.infer<typeof canvasNodeEventSchema>;

// The terminal `canvas-run-complete` frame carries the same authoritative
// result as GET /api/canvas/runs/:id, so one schema covers both.
export const canvasRunCompleteEventSchema = appRunResultSchema;
export type CanvasRunCompleteEvent = AppRunResult;

export type NodeRunState =
  'idle' | 'queued' | 'running' | 'success' | 'failed' | 'skipped' | 'canceled';
export type RunLifecycle = 'idle' | 'running' | 'completed' | 'failed' | 'cancelled';

export interface CanvasRunState {
  runId: string | null;
  lifecycle: RunLifecycle;
  nodes: Record<string, NodeRunState>;
  errors: Record<string, string>;
  /** Set on the click; lets terminal cancellation win over inferred success. */
  cancelRequested: boolean;
  lastError: string | null;
}

export type CanvasRunAction =
  | { type: 'start'; runId: string; nodeIds: readonly string[] }
  | { type: 'event'; event: CanvasNodeEvent }
  | { type: 'finish'; result: AppRunResult }
  | { type: 'cancel-requested' }
  | { type: 'start-failed'; message: string }
  | { type: 'reset' };

export function initialRunState(): CanvasRunState {
  return {
    runId: null,
    lifecycle: 'idle',
    nodes: {},
    errors: {},
    cancelRequested: false,
    lastError: null,
  };
}

export const IDLE_RUN_STATE: CanvasRunState = initialRunState();

// The runner emits `pending` only as an initial value and `cached`/`canceled`
// are terminal variants. `canceled` stays distinct from `skipped`: the former
// means the user stopped the run, the latter means an upstream failure blocked
// the node before it could start.
const STATUS_MAP = {
  pending: 'queued',
  running: 'running',
  cached: 'success',
  succeeded: 'success',
  failed: 'failed',
  skipped: 'skipped',
  canceled: 'canceled',
} as const satisfies Record<z.infer<typeof appNodeStatusSchema>, NodeRunState>;

const RANK: Record<NodeRunState, number> = {
  idle: 0,
  queued: 1,
  running: 2,
  success: 3,
  failed: 3,
  skipped: 3,
  canceled: 3,
};

export function mapNodeStatus(status: z.infer<typeof appNodeStatusSchema>): NodeRunState {
  return STATUS_MAP[status];
}

export function isTerminal(state: NodeRunState): boolean {
  return RANK[state] === 3;
}

function applyable(current: NodeRunState, next: NodeRunState): boolean {
  // Duplicate SSE frames (Last-Event-ID replay, reconnects) must be no-ops.
  if (current === next) return false;
  // Never move backwards or replace a terminal state.
  return RANK[next] > RANK[current];
}

function sameRecord<T>(a: Record<string, T>, b: Record<string, T>): boolean {
  const aKeys = Object.keys(a);
  if (aKeys.length !== Object.keys(b).length) return false;
  return aKeys.every((key) => a[key] === b[key]);
}

function inferLifecycle(state: CanvasRunState): RunLifecycle {
  if (state.lifecycle !== 'running') return state.lifecycle;
  const statuses = Object.values(state.nodes);
  if (statuses.length === 0 || !statuses.every((status) => isTerminal(status))) {
    return 'running';
  }
  if (state.cancelRequested) return 'cancelled';
  return statuses.includes('failed') ? 'failed' : 'completed';
}

function withLifecycle(state: CanvasRunState): CanvasRunState {
  const lifecycle = inferLifecycle(state);
  return lifecycle === state.lifecycle ? state : { ...state, lifecycle };
}

export function canvasRunReducer(state: CanvasRunState, action: CanvasRunAction): CanvasRunState {
  switch (action.type) {
    case 'start': {
      const nodes: Record<string, NodeRunState> = {};
      for (const id of action.nodeIds) nodes[id] = 'queued';
      return {
        runId: action.runId,
        lifecycle: 'running',
        nodes,
        errors: {},
        cancelRequested: false,
        lastError: null,
      };
    }
    case 'event': {
      const { event } = action;
      if (state.runId === null || event.runId !== state.runId) return state;
      const nextStatus = mapNodeStatus(event.status);
      const currentStatus = state.nodes[event.nodeId] ?? 'idle';
      if (!applyable(currentStatus, nextStatus)) return state;
      const errors =
        nextStatus === 'failed' && event.error !== undefined
          ? { ...state.errors, [event.nodeId]: event.error }
          : state.errors;
      return withLifecycle({
        ...state,
        nodes: { ...state.nodes, [event.nodeId]: nextStatus },
        errors,
      });
    }
    case 'finish': {
      if (state.runId === null || action.result.runId !== state.runId) return state;
      const nodes = { ...state.nodes };
      for (const [id, status] of Object.entries(action.result.statuses)) {
        nodes[id] = mapNodeStatus(status);
      }
      const errors = { ...state.errors, ...action.result.errors };
      const lifecycle: RunLifecycle =
        action.result.status === 'canceled'
          ? 'cancelled'
          : action.result.status === 'failed'
            ? 'failed'
            : 'completed';
      // The authoritative result confirms cancellation even if the SSE
      // terminal frame was missed.
      const cancelRequested = state.cancelRequested || action.result.status === 'canceled';
      // SSE replay and the fallback GET can deliver the same result; a second
      // application must not churn component state.
      if (
        lifecycle === state.lifecycle &&
        cancelRequested === state.cancelRequested &&
        sameRecord(nodes, state.nodes) &&
        sameRecord(errors, state.errors)
      ) {
        return state;
      }
      return {
        ...state,
        nodes,
        errors,
        lifecycle,
        cancelRequested,
      };
    }
    case 'cancel-requested': {
      if (state.lifecycle !== 'running' || state.cancelRequested) return state;
      return { ...state, cancelRequested: true };
    }
    case 'start-failed':
      return {
        ...initialRunState(),
        lifecycle: 'failed',
        lastError: action.message,
      };
    case 'reset':
      return initialRunState();
  }
}

export interface NodeStateCounts {
  total: number;
  queued: number;
  running: number;
  success: number;
  failed: number;
  skipped: number;
  canceled: number;
  terminal: number;
}

export function countNodeStates(state: CanvasRunState): NodeStateCounts {
  const counts: NodeStateCounts = {
    total: 0,
    queued: 0,
    running: 0,
    success: 0,
    failed: 0,
    skipped: 0,
    canceled: 0,
    terminal: 0,
  };
  for (const status of Object.values(state.nodes)) {
    counts.total += 1;
    if (status === 'idle') continue;
    counts[status] += 1;
    if (isTerminal(status)) counts.terminal += 1;
  }
  return counts;
}

export interface RunToolbarFlags {
  runAll: boolean;
  runSelected: boolean;
  cancel: boolean;
}

export interface RunToolbarInput {
  nodeCount: number;
  selectedCount: number;
}

export function runToolbarFlags(
  state: CanvasRunState,
  { nodeCount, selectedCount }: RunToolbarInput,
): RunToolbarFlags {
  const running = state.lifecycle === 'running';
  return {
    runAll: !running && nodeCount > 0,
    runSelected: !running && nodeCount > 0 && selectedCount > 0,
    cancel: running && state.runId !== null && !state.cancelRequested,
  };
}

export function runSummary(state: CanvasRunState): string {
  const counts = countNodeStates(state);
  const skipped = counts.skipped > 0 ? ` · ${counts.skipped} skipped` : '';
  const canceled = counts.canceled > 0 ? ` · ${counts.canceled} canceled` : '';
  switch (state.lifecycle) {
    case 'idle':
      return 'Not run yet';
    case 'running': {
      const parts = [`${counts.terminal}/${counts.total} done`];
      if (counts.running > 0) parts.push(`${counts.running} running`);
      if (state.cancelRequested) parts.push('cancelling');
      return parts.join(' · ');
    }
    case 'completed':
      return `${counts.success}/${counts.total} succeeded${skipped}`;
    case 'failed': {
      const reason = state.lastError === null ? '' : ` — ${state.lastError}`;
      return `${counts.success}/${counts.total} succeeded · ${counts.failed} failed${skipped}${reason}`;
    }
    case 'cancelled':
      return `Run cancelled · ${counts.terminal}/${counts.total} finished${canceled}${skipped}`;
  }
}

/** First non-stack line, capped, so a failed node tooltip stays compact. */
export function compactNodeError(message: string): string {
  const line = message.split(/\r?\n/).find((entry) => !/^\s*at\s/.test(entry)) ?? '';
  return line.length > 160 ? `${line.slice(0, 159)}…` : line;
}
