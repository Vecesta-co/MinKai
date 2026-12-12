import type { Capability } from '@minkai/shared';
import { ProviderError, type ProviderErrorCode, type ProviderErrorInfo } from './errors.js';
import { fnv1a, fnv1aBytes, synthesizePng } from './png.js';
import type {
  GenerationRequest,
  GenerationResult,
  Provider,
  ProviderCredentials,
  ProviderJobRef,
  ProviderKind,
  ProviderModel,
  ProviderPollResult,
  ProviderStreamEvent,
} from './types.js';

export interface MockFailure {
  code: ProviderErrorCode;
  count: number;
}

export interface MockProviderOptions {
  id?: string;
  displayName?: string;
  kind?: ProviderKind;
  capabilities?: Capability[];
  models?: ProviderModel[];
  latencyMs?: number;
  requireKey?: boolean;
  failSubmit?: MockFailure;
  failRun?: MockFailure;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
}

interface MockJob {
  request: GenerationRequest;
  startedAt: number;
  status: 'running' | 'succeeded' | 'failed' | 'canceled';
  result?: GenerationResult;
  error?: ProviderErrorInfo;
}

const DEFAULT_CAPABILITIES: Record<ProviderKind, Capability[]> = {
  hosted: ['text-to-image', 'image-to-image'],
  local: ['text-to-image'],
  llm: ['text'],
};

const DEFAULT_MODELS: Record<ProviderKind, ProviderModel[]> = {
  hosted: [
    { id: 'mock-image', name: 'Mock Image 1.0', capability: 'text-to-image' },
    { id: 'mock-image-edit', name: 'Mock Image Edit 1.0', capability: 'image-to-image' },
  ],
  local: [{ id: 'mock-local-image', name: 'Mock Local Image 1.0', capability: 'text-to-image' }],
  llm: [{ id: 'mock-chat', name: 'Mock Chat 1.0', capability: 'text' }],
};

const KEY_PATTERN = /^mock-[A-Za-z0-9-]{4,}$/;
const MIN_SIZE = 16;
const MAX_SIZE = 2048;

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function readSize(params: Record<string, unknown>, key: 'width' | 'height'): number {
  const value = params[key] ?? 512;
  if (
    typeof value !== 'number' ||
    !Number.isInteger(value) ||
    value < MIN_SIZE ||
    value > MAX_SIZE
  ) {
    throw new ProviderError(
      'invalid-input',
      `params.${key} must be an integer in ${MIN_SIZE}..${MAX_SIZE}`,
    );
  }
  return value;
}

export class MockProvider implements Provider {
  readonly id: string;
  readonly displayName: string;
  readonly kind: ProviderKind;

  private readonly caps: Capability[];
  private readonly models: ProviderModel[];
  private readonly latencyMs: number;
  private readonly requireKey: boolean;
  private readonly now: () => number;
  private readonly sleep: (ms: number) => Promise<void>;
  private readonly jobs = new Map<string, MockJob>();
  private readonly failSubmit: MockFailure;
  private readonly failRun: MockFailure;
  private nextJobId = 1;

  constructor(options: MockProviderOptions = {}) {
    this.id = options.id ?? 'mock';
    this.kind = options.kind ?? 'hosted';
    this.displayName = options.displayName ?? 'Mock Provider';
    this.caps = [...(options.capabilities ?? DEFAULT_CAPABILITIES[this.kind])];
    this.models = [...(options.models ?? DEFAULT_MODELS[this.kind])];
    this.latencyMs = options.latencyMs ?? 50;
    this.requireKey = options.requireKey ?? false;
    this.now = options.now ?? Date.now;
    this.sleep = options.sleep ?? defaultSleep;
    this.failSubmit = { code: 'provider-down', count: 0, ...options.failSubmit };
    this.failRun = { code: 'provider-down', count: 0, ...options.failRun };
  }

  capabilities(): Capability[] {
    return [...this.caps];
  }

  async listModels(): Promise<ProviderModel[]> {
    return this.models.map((model) => ({ ...model }));
  }

  async validateCredentials(credentials: ProviderCredentials): Promise<void> {
    if (!this.requireKey) return;
    if (credentials.apiKey === undefined || !KEY_PATTERN.test(credentials.apiKey)) {
      throw new ProviderError('auth', 'A valid API key is required (expected format: mock-…).');
    }
  }

  async submit(request: GenerationRequest): Promise<ProviderJobRef> {
    if (!this.caps.includes(request.capability)) {
      throw new ProviderError('unsupported', `Capability ${request.capability} is not supported.`);
    }
    const model = this.models.find((entry) => entry.id === request.modelId);
    if (!model) {
      throw new ProviderError('invalid-input', `Unknown model: ${request.modelId}`);
    }
    if (model.capability !== request.capability) {
      throw new ProviderError(
        'unsupported',
        `Model ${model.id} does not support ${request.capability}.`,
      );
    }
    if (request.prompt.trim().length === 0) {
      throw new ProviderError('invalid-input', 'Prompt must not be empty.');
    }
    if (
      (request.capability === 'image-to-image' || request.capability === 'image-to-video') &&
      request.inputs.length === 0
    ) {
      throw new ProviderError(
        'invalid-input',
        `${request.capability} requires at least one input asset.`,
      );
    }
    readSize(request.params, 'width');
    readSize(request.params, 'height');
    if (this.failSubmit.count > 0) {
      this.failSubmit.count -= 1;
      throw new ProviderError(
        this.failSubmit.code,
        `Mock submit failure (${this.failSubmit.code}).`,
      );
    }
    const jobId = `mock-job-${this.nextJobId}`;
    this.nextJobId += 1;
    this.jobs.set(jobId, { request, startedAt: this.now(), status: 'running' });
    return { providerId: this.id, jobId };
  }

  async poll(ref: ProviderJobRef): Promise<ProviderPollResult> {
    const job = this.lookup(ref);
    if (job.status === 'running') {
      const elapsed = this.now() - job.startedAt;
      if (elapsed < this.latencyMs) {
        return { status: 'running', progress: Math.max(0, elapsed / this.latencyMs) };
      }
      this.complete(job);
    }
    if (job.status === 'succeeded' && job.result)
      return { status: 'succeeded', result: job.result };
    if (job.status === 'failed' && job.error) return { status: 'failed', error: job.error };
    return { status: 'canceled' };
  }

  async cancel(ref: ProviderJobRef): Promise<void> {
    const job = this.lookup(ref);
    if (job.status === 'running') job.status = 'canceled';
  }

  async *stream(ref: ProviderJobRef): AsyncIterable<ProviderStreamEvent> {
    for (;;) {
      const state = await this.poll(ref);
      if (state.status === 'queued' || state.status === 'running') {
        yield { type: 'progress', progress: state.progress };
        await this.sleep(Math.max(1, Math.floor(this.latencyMs / 4)));
        continue;
      }
      if (state.status === 'succeeded') yield { type: 'succeeded', result: state.result };
      else if (state.status === 'failed') yield { type: 'failed', error: state.error };
      else yield { type: 'canceled' };
      return;
    }
  }

  private lookup(ref: ProviderJobRef): MockJob {
    if (ref.providerId !== this.id) {
      throw new ProviderError('invalid-input', `Unknown provider: ${ref.providerId}`);
    }
    const job = this.jobs.get(ref.jobId);
    if (!job) throw new ProviderError('invalid-input', `Unknown job: ${ref.jobId}`);
    return job;
  }

  private complete(job: MockJob): void {
    if (this.failRun.count > 0) {
      this.failRun.count -= 1;
      job.status = 'failed';
      job.error = new ProviderError(
        this.failRun.code,
        `Mock run failure (${this.failRun.code}).`,
      ).toInfo();
      return;
    }
    job.status = 'succeeded';
    job.result = this.buildResult(job.request);
  }

  private buildResult(request: GenerationRequest): GenerationResult {
    const seed = request.seed ?? fnv1a(request.prompt);
    const metadata: Record<string, unknown> = { provider: this.id, model: request.modelId, seed };
    if (request.capability.includes('video')) metadata.demoOutput = 'representative-frame';
    if (request.capability === 'text') {
      return {
        assets: [],
        metadata: { ...metadata, text: `Mock completion for: ${request.prompt}` },
      };
    }
    const width = readSize(request.params, 'width');
    const height = readSize(request.params, 'height');
    const salt =
      request.capability === 'image-to-image' || request.capability === 'image-to-video'
        ? String(fnv1aBytes(request.inputs[0]?.data ?? new Uint8Array()))
        : undefined;
    const data = synthesizePng({ width, height, seed, prompt: request.prompt, salt });
    return {
      assets: [{ kind: 'image', mimeType: 'image/png', data, width, height }],
      metadata,
      cost: this.kind === 'hosted' ? { amount: 0.01, currency: 'USD' } : undefined,
    };
  }
}
