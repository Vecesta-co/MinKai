import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { asProviderError } from '@minkai/providers';
import {
  configureKeyBodySchema,
  maskedKeySchema,
  providerInfoSchema,
  providerTestResultSchema,
  type ProviderInfo,
} from '@minkai/shared';
import { AppError } from '../errors.js';
import type { ProviderRegistry } from '../providers/registry.js';
import type { KeyVault } from '../vault/store.js';

const idParams = z.object({ id: z.string().min(1) });

// A provider error message must never echo the secret back to the caller.
function redact(message: string, apiKey: string | null): string {
  return apiKey && message.includes(apiKey) ? message.split(apiKey).join('[redacted]') : message;
}

export function registerProviderRoutes(app: FastifyInstance, registry: ProviderRegistry, vault: KeyVault): void {
  app.get('/api/providers', async () => {
    const masked = await vault.listMasked();
    const byId = new Map(masked.map((key) => [key.providerId, key]));
    return registry.list().map((def) => {
      const key = byId.get(def.id) ?? null;
      const info: ProviderInfo = {
        id: def.id,
        displayName: def.displayName,
        kind: def.kind,
        requiresKey: def.requiresKey,
        capabilities: def.capabilities,
        models: def.models,
        key,
        status: def.requiresKey && key === null ? 'needs-key' : 'ready',
        verification: def.verification ?? 'mock',
      };
      return providerInfoSchema.parse(info);
    });
  });

  app.post('/api/providers/:id/key', async (request, reply) => {
    const { id } = idParams.parse(request.params);
    if (!registry.get(id)) throw new AppError(404, 'UNKNOWN_PROVIDER', `Unknown provider: ${id}`);
    const { apiKey } = configureKeyBodySchema.parse(request.body);
    const masked = await vault.setKey(id, apiKey);
    return reply.status(200).send(maskedKeySchema.parse(masked));
  });

  app.delete('/api/providers/:id/key', async (request, reply) => {
    const { id } = idParams.parse(request.params);
    if (!registry.get(id)) throw new AppError(404, 'UNKNOWN_PROVIDER', `Unknown provider: ${id}`);
    await vault.deleteKey(id);
    return reply.status(204).send();
  });

  app.post('/api/providers/:id/test', async (request) => {
    const { id } = idParams.parse(request.params);
    const def = registry.get(id);
    if (!def) throw new AppError(404, 'UNKNOWN_PROVIDER', `Unknown provider: ${id}`);
    const apiKey = def.requiresKey ? await vault.getKey(id) : null;
    if (def.requiresKey && apiKey === null) {
      return providerTestResultSchema.parse({ ok: false, code: 'auth', message: `No API key configured for ${id}.` });
    }
    const credentials = apiKey ? { apiKey } : {};
    try {
      await registry.create(id, credentials).validateCredentials(credentials);
      return providerTestResultSchema.parse({ ok: true });
    } catch (error) {
      const failure = asProviderError(error);
      return providerTestResultSchema.parse({ ok: false, code: failure.code, message: redact(failure.message, apiKey) });
    }
  });
}