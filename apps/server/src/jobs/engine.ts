import { randomUUID } from 'node:crypto';
import { CATALOG } from '@minkai/catalog';
import {
  asProviderError,
  ProviderError,
  type AssetRef,
  type GenerationRequest,
  type GenerationResult,
  type Provider,
} from '@minkai/providers';
import type { Asset, CreateJobBody, Job } from '@minkai/shared';
import type { AssetStore } from '../assets/store.js';
import type { Db } from '../db/index.js';
import { AppError } from '../errors.js';
import { assertProviderBaseUrl } from '../providers/configured.js';
import type { ProviderRegistry } from '../providers/registry.js';
import { readProviderSettings } from '../providers/settings.js';
import type { SseManager } from '../sse.js';
import type { KeyVault } from '../vault/store.js';
import { backoffDelay } from './backoff.js';
import {
  getJobRow,
  insertJob,
  queuedEligible,
  recoverRunning,
  runningCountByProvider,
  runningRows,
  toJob,
  updateJob,
  type JobPatch,
  type JobRow,
} from './queue.js';

export interface JobEngineOptions {
  db: Db;
  registry: ProviderRegistry;
  vault: KeyVault;
  assets: AssetStore;
  sse: SseManager;
  concurrency?: Record<string, number>;
  maxAttempts?: number;
  backoffBaseMs?: number;
  backoffCapMs?: number;
  tickMs?: number;
  now?: () => number;
}

const DEFAULT_CONCURRENCY: Record<string, number> = {
  'mock-hosted': 2,
  'mock-local': 1,
  'mock-llm': 4,
  fal: 2,
  replicate: 2,
  higgsfield: 2,
  comfyui: 1,
  'openai-compatible': 4,
};

interface StoredInput {
  prompt: string;
  negativePrompt?: string;
  params: Record<string, unknown>;
  inputs: string[];
  seed?: number;
}

export class JobEngine {
  private readonly db: Db;
  private readonly registry: ProviderRegistry;
  private readonly vault: KeyVault;
  private readonly assets: AssetStore;
  private readonly sse: SseManager;
  private readonly concurrency: Record<string, number>;
  private readonly maxAttempts: number;
  private readonly backoffBaseMs: number;
  private readonly backoffCapMs: number;
  private readonly tickMs: number;
  private readonly now: () => number;
  private timer: NodeJS.Timeout | undefined;
  private ticking = false;
  // Providers are stateful (the mock keeps jobs in memory; real adapters hold
  // HTTP/WS clients), so reuse one instance per provider and rebuild it only
  // when its credentials or connection settings change.
  private readonly providers = new Map<string, { cacheKey: string; provider: Provider }>();

  constructor(options: JobEngineOptions) {
    this.db = options.db;
    this.registry = options.registry;
    this.vault = options.vault;
    this.assets = options.assets;
    this.sse = options.sse;
    this.concurrency = options.concurrency ?? DEFAULT_CONCURRENCY;
    this.maxAttempts = options.maxAttempts ?? 3;
    this.backoffBaseMs = options.backoffBaseMs ?? 500;
    this.backoffCapMs = options.backoffCapMs ?? 30000;
    this.tickMs = options.tickMs ?? 200;
    this.now = options.now ?? Date.now;
  }

  async start(): Promise<void> {
    await this.recover();
    this.timer = setInterval(() => this.tick(), this.tickMs);
    this.timer.unref();
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = undefined;
    for (const { provider } of this.providers.values()) provider.dispose?.();
    this.providers.clear();
  }

  async recover(): Promise<number> {
    const recovered = await recoverRunning(this.db, this.nowIso());
    for (const row of recovered) this.sse.broadcast('job', toJob(row));
    return recovered.length;
  }

  async createJob(body: CreateJobBody): Promise<Job> {
    const def = this.registry.get(body.providerId);
    if (!def) throw new AppError(404, 'UNKNOWN_PROVIDER', `Unknown provider: ${body.providerId}`);
    if (!this.registry.servesModel(body.providerId, body.modelId)) {
      throw new AppError(
        400,
        'MODEL_NOT_SERVED',
        `Provider ${body.providerId} does not serve ${body.modelId}.`,
      );
    }
    if (!def.capabilities.includes(body.capability)) {
      throw new AppError(
        400,
        'UNSUPPORTED_CAPABILITY',
        `Provider ${body.providerId} does not support ${body.capability}.`,
      );
    }
    const catalogModel = CATALOG.find((model) => model.id === body.modelId);
    const params = catalogModel ? catalogModel.paramsSchema.parse(body.params) : body.params;
    const input: StoredInput = {
      prompt: body.prompt,
      negativePrompt: body.negativePrompt,
      params,
      inputs: body.inputs,
      seed: body.seed,
    };
    const nowIso = this.nowIso();
    const row: JobRow = {
      id: randomUUID(),
      projectId: body.projectId ?? null,
      providerId: body.providerId,
      modelId: body.modelId,
      capability: body.capability,
      status: 'queued',
      progress: 0,
      attempts: 0,
      providerJobId: null,
      nextRunAt: null,
      input: JSON.stringify(input),
      error: null,
      errorCode: null,
      costAmount: null,
      costCurrency: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    await insertJob(this.db, row);
    const job = toJob(row);
    this.sse.broadcast('job', job);
    return job;
  }

  async cancelJob(id: string): Promise<Job> {
    const row = await getJobRow(this.db, id);
    if (!row) throw new AppError(404, 'JOB_NOT_FOUND', `Unknown job: ${id}`);
    if (row.status === 'queued' || row.status === 'running') {
      if (row.status === 'running' && row.providerJobId) {
        const provider = await this.providerFor(row.providerId).catch(() => null);
        await provider
          ?.cancel({ providerId: row.providerId, jobId: row.providerJobId })
          .catch(() => undefined);
      }
      return this.setJob(id, { status: 'canceled', providerJobId: null });
    }
    return toJob(row);
  }

  async tick(): Promise<void> {
    if (this.ticking) return;
    this.ticking = true;
    try {
      await this.pollRunning();
      await this.startQueued();
    } finally {
      this.ticking = false;
    }
  }

  private async startQueued(): Promise<void> {
    const counts = await runningCountByProvider(this.db);
    const eligible = await queuedEligible(this.db, this.nowIso());
    for (const row of eligible) {
      const limit = this.concurrency[row.providerId] ?? 1;
      const running = counts.get(row.providerId) ?? 0;
      if (running >= limit) continue;
      counts.set(row.providerId, running + 1);
      await this.launch(row);
    }
  }

  private async launch(row: JobRow): Promise<void> {
    const attempts = row.attempts + 1;
    await this.setJob(row.id, { status: 'running', attempts, progress: 0, providerJobId: null });
    try {
      const provider = await this.providerFor(row.providerId);
      const ref = await provider.submit(await this.buildRequest(row));
      await this.setJob(row.id, { providerJobId: ref.jobId });
    } catch (error) {
      await this.handleFailure(row.id, attempts, asProviderError(error));
    }
  }

  private async pollRunning(): Promise<void> {
    for (const row of await runningRows(this.db)) {
      if (!row.providerJobId) continue;
      try {
        const provider = await this.providerFor(row.providerId);
        const state = await provider.poll({ providerId: row.providerId, jobId: row.providerJobId });
        if (state.status === 'queued' || state.status === 'running') {
          await this.setJob(row.id, { progress: state.progress });
        } else if (state.status === 'succeeded') {
          await this.succeed(row, state.result);
        } else if (state.status === 'failed') {
          await this.handleFailure(
            row.id,
            row.attempts,
            new ProviderError(state.error.code, state.error.message, {
              retryable: state.error.retryable,
            }),
          );
        } else {
          await this.setJob(row.id, { status: 'canceled', providerJobId: null });
        }
      } catch (error) {
        await this.handleFailure(row.id, row.attempts, asProviderError(error));
      }
    }
  }

  private async succeed(row: JobRow, result: GenerationResult): Promise<void> {
    const patch: JobPatch = {
      status: 'succeeded',
      progress: 1,
      error: null,
      errorCode: null,
      providerJobId: null,
      costAmount: result.cost?.amount ?? null,
      costCurrency: result.cost?.currency ?? null,
    };
    const prepared: Asset[] = [];
    for (const asset of result.assets) {
      prepared.push(
        await this.assets.prepare({
          projectId: row.projectId,
          jobId: row.id,
          kind: asset.kind,
          mimeType: asset.mimeType,
          data: asset.data,
          width: asset.width,
          height: asset.height,
          durationMs: asset.durationMs,
        }),
      );
    }
    await this.db.transaction(async (tx) => {
      for (const asset of prepared) await this.assets.insert(asset, tx);
      await updateJob(tx, row.id, patch, this.nowIso());
    });
    const updated = await getJobRow(this.db, row.id);
    if (!updated) throw new AppError(404, 'JOB_NOT_FOUND', `Unknown job: ${row.id}`);
    this.sse.broadcast('job', toJob(updated));
  }

  private async handleFailure(id: string, attempts: number, error: ProviderError): Promise<void> {
    if (error.retryable && attempts < this.maxAttempts) {
      const nextRunAt = new Date(
        this.now() + backoffDelay(attempts, this.backoffBaseMs, this.backoffCapMs),
      ).toISOString();
      await this.setJob(id, {
        status: 'queued',
        providerJobId: null,
        nextRunAt,
        error: error.message,
        errorCode: error.code,
      });
    } else {
      await this.setJob(id, {
        status: 'failed',
        providerJobId: null,
        nextRunAt: null,
        error: error.message,
        errorCode: error.code,
      });
    }
  }

  private async providerFor(providerId: string): Promise<Provider> {
    const def = this.registry.get(providerId);
    if (!def) throw new ProviderError('invalid-input', `Unknown provider: ${providerId}`);
    // Optional-secret providers (ComfyUI auth header, LLM key) also store their
    // secret in the vault, so always attempt a read; only requiresKey gates it.
    const apiKey = await this.vault.getKey(providerId);
    if (def.requiresKey && !apiKey) {
      throw new ProviderError('auth', `No API key configured for ${providerId}.`);
    }
    const settings = await readProviderSettings(this.db, providerId);
    await assertProviderBaseUrl(this.registry, providerId, settings.baseUrl);
    const cacheKey = JSON.stringify({ apiKey, settings });
    const cached = this.providers.get(providerId);
    if (cached && cached.cacheKey === cacheKey) return cached.provider;
    cached?.provider.dispose?.();
    const provider = this.registry.create(providerId, apiKey ? { apiKey } : {}, settings);
    this.providers.set(providerId, { cacheKey, provider });
    return provider;
  }

  private async buildRequest(row: JobRow): Promise<GenerationRequest> {
    const input = JSON.parse(row.input) as StoredInput;
    const inputs: AssetRef[] = [];
    for (const assetId of input.inputs) {
      const asset = await this.assets.get(assetId);
      if (!asset) throw new ProviderError('invalid-input', `Unknown input asset: ${assetId}`);
      inputs.push({
        assetId,
        kind: asset.kind,
        mimeType: asset.mimeType,
        data: this.assets.readBytes(asset),
      });
    }
    return {
      capability: row.capability as GenerationRequest['capability'],
      modelId: row.modelId,
      prompt: input.prompt,
      negativePrompt: input.negativePrompt,
      params: input.params,
      inputs,
      seed: input.seed,
    };
  }

  private async setJob(id: string, patch: JobPatch): Promise<Job> {
    await updateJob(this.db, id, patch, this.nowIso());
    const row = await getJobRow(this.db, id);
    if (!row) throw new AppError(404, 'JOB_NOT_FOUND', `Unknown job: ${id}`);
    const job = toJob(row);
    this.sse.broadcast('job', job);
    return job;
  }

  private nowIso(): string {
    return new Date(this.now()).toISOString();
  }
}
