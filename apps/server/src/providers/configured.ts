import { asProviderError, type Provider } from '@minkai/providers';
import type { Db } from '../db/index.js';
import { AppError } from '../errors.js';
import { assertSafeUrl } from '../ssrf.js';
import type { KeyVault } from '../vault/store.js';
import type { ProviderRegistry } from './registry.js';
import { readProviderSettings } from './settings.js';

export async function assertProviderBaseUrl(
  registry: ProviderRegistry,
  id: string,
  baseUrl: string | undefined,
): Promise<void> {
  if (baseUrl === undefined) return;
  const def = registry.get(id);
  if (!def) throw new AppError(404, 'UNKNOWN_PROVIDER', `Unknown provider: ${id}`);
  await assertSafeUrl(baseUrl, { policy: def.kind === 'hosted' ? 'remote' : 'local' });
}

// Builds a provider with its stored connection settings and optional vault
// secret, re-validating the base URL (DNS) at the point of use.
export async function createConfiguredProvider(
  registry: ProviderRegistry,
  vault: KeyVault,
  db: Db,
  id: string,
): Promise<Provider> {
  const def = registry.get(id);
  if (!def) throw new AppError(404, 'UNKNOWN_PROVIDER', `Unknown provider: ${id}`);
  const apiKey = await vault.getKey(id);
  if (def.requiresKey && apiKey === null) {
    throw new AppError(400, 'KEY_REQUIRED', `No API key configured for ${id}.`);
  }
  const settings = await readProviderSettings(db, id);
  await assertProviderBaseUrl(registry, id, settings.baseUrl);
  return registry.create(id, apiKey ? { apiKey } : {}, settings);
}

// Routes that call a provider directly translate the provider taxonomy into an
// HTTP error; the job engine does this internally for queued jobs.
export function providerFailure(error: unknown): AppError {
  if (error instanceof AppError) return error;
  const failure = asProviderError(error);
  const status =
    failure.code === 'rate-limit'
      ? 429
      : failure.code === 'provider-down' || failure.code === 'timeout'
        ? 503
        : 400;
  return new AppError(status, failure.code, failure.message);
}
