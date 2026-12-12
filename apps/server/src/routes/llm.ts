import type { FastifyInstance } from 'fastify';
import { OpenAICompatibleProvider, type Provider } from '@minkai/providers';
import { enhanceBodySchema, enhanceResultSchema } from '@minkai/shared';
import type { Db } from '../db/index.js';
import { AppError } from '../errors.js';
import { createConfiguredProvider, providerFailure } from '../providers/configured.js';
import { readSystemPrompt } from '../providers/prompts.js';
import type { ProviderRegistry } from '../providers/registry.js';
import { readProviderSettings } from '../providers/settings.js';
import type { KeyVault } from '../vault/store.js';

export function registerLlmRoutes(
  app: FastifyInstance,
  registry: ProviderRegistry,
  vault: KeyVault,
  db: Db,
): void {
  app.post('/api/llm/enhance', async (request) => {
    const { prompt, mode } = enhanceBodySchema.parse(request.body);
    const systemPrompt = await readSystemPrompt(mode);
    let provider: Provider | null = null;
    try {
      const created = await createConfiguredProvider(registry, vault, db, 'openai-compatible');
      provider = created;
      if (!(created instanceof OpenAICompatibleProvider)) {
        throw new AppError(
          500,
          'INTERNAL',
          'The openai-compatible provider is not configured correctly.',
        );
      }
      const enhanced = await created.enhance(prompt, systemPrompt);
      const settings = await readProviderSettings(db, 'openai-compatible');
      return enhanceResultSchema.parse({ original: prompt, enhanced, model: settings.model ?? '' });
    } catch (error) {
      throw providerFailure(error);
    } finally {
      provider?.dispose?.();
    }
  });
}
