import { OpenAICompatibleProvider, type Provider } from '@minkai/providers';
import type { EnhanceMode } from '@minkai/shared';
import type { AssetStore } from '../assets/store.js';
import type { Db } from '../db/index.js';
import { AppError } from '../errors.js';
import type { JobEngine } from '../jobs/engine.js';
import { getJobRow, toJob } from '../jobs/queue.js';
import { createConfiguredProvider } from '../providers/configured.js';
import { readSystemPrompt } from '../providers/prompts.js';
import type { ProviderRegistry } from '../providers/registry.js';
import type { SseManager } from '../sse.js';
import type { KeyVault } from '../vault/store.js';
import { MemoryCache } from './cache.js';
import { CanvasRunner } from './runner.js';
import type { RunnerDeps } from './types.js';

export interface CanvasSetupDeps {
  engine: JobEngine;
  assets: AssetStore;
  registry: ProviderRegistry;
  vault: KeyVault;
  db: Db;
  sse: SseManager;
}

// Binds the runner to the live job engine, asset store and LLM helper. The
// enhance path mirrors the Studio route: a configured OpenAI-compatible provider
// with the editable system prompt, disposed after each call.
export function createCanvasRunner(d: CanvasSetupDeps): CanvasRunner {
  const deps: RunnerDeps = {
    createJob: (body) => d.engine.createJob(body),
    getJob: async (id) => {
      const row = await getJobRow(d.db, id);
      return row ? toJob(row) : null;
    },
    cancelJob: async (id) => {
      await d.engine.cancelJob(id);
    },
    assetsForJob: async (jobId) => (await d.assets.listByJob(jobId)).map((asset) => asset.id),
    enhance: (prompt, mode) => enhance(d, prompt, mode),
    cache: new MemoryCache(),
    emit: (event) => {
      d.sse.broadcast('canvas-node', event);
    },
    emitComplete: (result) => {
      d.sse.broadcast('canvas-run-complete', result);
    },
    sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    now: () => Date.now(),
  };
  return new CanvasRunner(deps);
}

async function enhance(d: CanvasSetupDeps, prompt: string, mode: EnhanceMode): Promise<string> {
  let provider: Provider | null = null;
  try {
    const created = await createConfiguredProvider(d.registry, d.vault, d.db, 'openai-compatible');
    provider = created;
    if (!(created instanceof OpenAICompatibleProvider)) {
      throw new AppError(
        500,
        'INTERNAL',
        'The openai-compatible provider is not configured correctly.',
      );
    }
    return await created.enhance(prompt, await readSystemPrompt(mode));
  } finally {
    provider?.dispose?.();
  }
}
