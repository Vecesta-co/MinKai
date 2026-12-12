import { afterEach, describe, expect, it } from 'vitest';
import type {
  GenerationRequest,
  Provider,
  ProviderJobRef,
  ProviderModel,
  ProviderPollResult,
} from '@minkai/providers';
import type { Capability, ProviderSettings } from '@minkai/shared';
import type { ProviderDefinition } from '../src/providers/registry.js';
import { writeProviderSettings } from '../src/providers/settings.js';
import { body, cleanupHarness, makeHarness, status } from './fixtures/engine-harness.js';

afterEach(cleanupHarness);

function stubDefinition(
  created: (ProviderSettings | undefined)[],
  disposed: { count: number },
  kind: ProviderDefinition['kind'] = 'local',
): ProviderDefinition {
  const models: ProviderModel[] = [{ id: 'sd-1.5', name: 'SD 1.5', capability: 'text-to-image' }];
  return {
    id: 'mock-local',
    displayName: 'Stub',
    kind,
    requiresKey: false,
    capabilities: ['text-to-image'],
    models,
    create: (_credentials, settings) => {
      created.push(settings);
      const provider: Provider = {
        id: 'mock-local',
        displayName: 'Stub',
        kind,
        capabilities: (): Capability[] => ['text-to-image'],
        listModels: async () => models,
        validateCredentials: async () => undefined,
        submit: async (_request: GenerationRequest): Promise<ProviderJobRef> => ({
          providerId: 'mock-local',
          jobId: 'j1',
        }),
        poll: async (_ref: ProviderJobRef): Promise<ProviderPollResult> => ({
          status: 'running',
          progress: 0.5,
        }),
        cancel: async () => undefined,
        dispose: () => {
          disposed.count += 1;
        },
      };
      return provider;
    },
  };
}

describe('JobEngine provider caching with connection settings', () => {
  it('reuses a provider while settings are unchanged, then disposes and rebuilds on change', async () => {
    const created: (ProviderSettings | undefined)[] = [];
    const disposed = { count: 0 };
    const h = await makeHarness({ defs: [stubDefinition(created, disposed)] });
    await writeProviderSettings(h.db, 'mock-local', { baseUrl: 'http://127.0.0.1:1111' });
    await h.engine.createJob(body());

    await h.engine.tick();
    expect(created).toHaveLength(1);
    expect(created[0]?.baseUrl).toBe('http://127.0.0.1:1111');
    expect(disposed.count).toBe(0);

    await h.engine.tick();
    expect(created).toHaveLength(1);
    expect(disposed.count).toBe(0);

    await writeProviderSettings(h.db, 'mock-local', { baseUrl: 'http://127.0.0.1:2222' });
    await h.engine.tick();
    expect(created).toHaveLength(2);
    expect(created[1]?.baseUrl).toBe('http://127.0.0.1:2222');
    expect(disposed.count).toBe(1);
  });

  it('revalidates stored hosted URLs before constructing a provider', async () => {
    const created: (ProviderSettings | undefined)[] = [];
    const h = await makeHarness({
      defs: [stubDefinition(created, { count: 0 }, 'hosted')],
      maxAttempts: 1,
    });
    await writeProviderSettings(h.db, 'mock-local', { baseUrl: 'http://127.0.0.1:9999' });
    const job = await h.engine.createJob(body());

    await h.engine.tick();

    expect(created).toHaveLength(0);
    expect(await status(h.db, job.id)).toMatchObject({
      status: 'failed',
      errorCode: 'provider-down',
    });
  });
});
