import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { asProviderError, type Provider } from '@minkai/providers';
import {
  configureKeyBodySchema,
  maskedKeySchema,
  providerInfoSchema,
  providerSettingsSchema,
  providerTestResultSchema,
  type ProviderInfo,
} from '@minkai/shared';
import type { Db } from '../db/index.js';
import { AppError } from '../errors.js';
import { assertProviderBaseUrl } from '../providers/configured.js';
import type { ProviderRegistry } from '../providers/registry.js';
import { readProviderSettings, writeProviderSettings } from '../providers/settings.js';
import type { KeyVault } from '../vault/store.js';

const idParams = z.object({ id: z.string().min(1) });

// A provider error message must never echo the secret back to the caller.
function redact(message: string, apiKey: string | null): string {
  return apiKey && message.includes(apiKey) ? message.split(apiKey).join('[redacted]') : message;
}

export function registerProviderRoutes(
  app: FastifyInstance,
  registry: ProviderRegistry,
  vault: KeyVault,
  db: Db,
): void {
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

  app.get('/api/providers/:id/settings', async (request) => {
    const { id } = idParams.parse(request.params);
    if (!registry.get(id)) throw new AppError(404, 'UNKNOWN_PROVIDER', `Unknown provider: ${id}`);
    return providerSettingsSchema.parse(await readProviderSettings(db, id));
  });

  app.put('/api/providers/:id/settings', async (request) => {
    const { id } = idParams.parse(request.params);
    if (!registry.get(id)) throw new AppError(404, 'UNKNOWN_PROVIDER', `Unknown provider: ${id}`);
    const settings = providerSettingsSchema.parse(request.body);
    await assertProviderBaseUrl(registry, id, settings.baseUrl);
    return providerSettingsSchema.parse(await writeProviderSettings(db, id, settings));
  });

  app.post('/api/providers/:id/test', async (request) => {
    const { id } = idParams.parse(request.params);
    const def = registry.get(id);
    if (!def) throw new AppError(404, 'UNKNOWN_PROVIDER', `Unknown provider: ${id}`);
    const apiKey = await vault.getKey(id);
    if (def.requiresKey && apiKey === null) {
      return providerTestResultSchema.parse({
        ok: false,
        code: 'auth',
        message: `No API key configured for ${id}.`,
      });
    }
    const settings = await readProviderSettings(db, id);
    const credentials = apiKey ? { apiKey } : {};
    let provider: Provider | null = null;
    try {
      await assertProviderBaseUrl(registry, id, settings.baseUrl);
      provider = registry.create(id, credentials, settings);
      await provider.validateCredentials(credentials);
      return providerTestResultSchema.parse({ ok: true });
    } catch (error) {
      if (error instanceof AppError) {
        return providerTestResultSchema.parse({
          ok: false,
          code: 'invalid-input',
          message: redact(error.message, apiKey),
        });
      }
      const failure = asProviderError(error);
      return providerTestResultSchema.parse({
        ok: false,
        code: failure.code,
        message: redact(failure.message, apiKey),
      });
    } finally {
      provider?.dispose?.();
    }
  });
}
