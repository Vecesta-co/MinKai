import type { CreateJobBody, EnhanceMode, Job } from '@minkai/shared';

export type NodeStatus =
  'pending' | 'running' | 'cached' | 'succeeded' | 'failed' | 'skipped' | 'canceled';

// What flows along an edge. A text port carries `text`; an image/video port carries
// `assetIds` + `kind`; number/seed ports carry `number`. Only the fields a port
// actually uses are populated.
export interface NodeValue {
  text?: string;
  assetIds?: string[];
  kind?: 'image' | 'video';
  number?: number;
}

export interface CanvasNodeEvent {
  runId: string;
  nodeId: string;
  status: NodeStatus;
  error?: string;
  value?: NodeValue;
  jobId?: string;
}

export type RunStatus = 'succeeded' | 'failed' | 'canceled';

export interface RunResult {
  runId: string;
  status: RunStatus;
  statuses: Record<string, NodeStatus>;
  values: Record<string, NodeValue>;
  errors: Record<string, string>;
}

// Per-node result cache keyed by the compiler's stable input fingerprint, so an
// unchanged node (and everything downstream of it) is not re-run.
export interface CacheStore {
  get(key: string): Promise<NodeValue | null>;
  set(key: string, value: NodeValue): Promise<void>;
}

// Everything the runner needs from the outside world, injected so the same
// orchestration runs against the real job engine in production and a fake in tests.
export interface RunnerDeps {
  createJob(body: CreateJobBody): Promise<Job>;
  getJob(id: string): Promise<Job | null>;
  cancelJob(id: string): Promise<void>;
  assetsForJob(jobId: string): Promise<string[]>;
  enhance(prompt: string, mode: EnhanceMode): Promise<string>;
  cache: CacheStore;
  emit(event: CanvasNodeEvent): void;
  /** The single terminal payload, broadcast after the run result is stored. */
  emitComplete?(result: RunResult): void;
  sleep(ms: number): Promise<void>;
  now(): number;
  pollMs?: number;
  jobTimeoutMs?: number;
}

export interface RunOptions {
  runId?: string;
  selected?: string[];
  projectId?: string | null;
}

// Thrown when a node is aborted mid-run; the runner reports it as `canceled`,
// never as a failure, so downstream nodes skip rather than error.
export class CanceledError extends Error {
  constructor() {
    super('Node canceled.');
    this.name = 'CanceledError';
  }
}
