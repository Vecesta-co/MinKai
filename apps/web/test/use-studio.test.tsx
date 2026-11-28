// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { HardwareProfile, ModelInfo, ProviderInfo } from '@minkai/shared';
import { useStudio } from '../src/lib/use-studio';
import { stubDomApis } from './dom-setup';
import { FakeEventSource } from './fake-event-source';

const api = vi.hoisted(() => ({
  models: vi.fn(),
  providers: vi.fn(),
  jobs: vi.fn(),
  assets: vi.fn(),
  systemProfile: vi.fn(),
}));

vi.mock('../src/lib/api-client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/lib/api-client')>();
  return { ...actual, createApiClient: () => api };
});

stubDomApis();

const MODEL: ModelInfo = {
  id: 'sd-1.5',
  name: 'Stable Diffusion 1.5',
  provider: 'mock-local',
  capabilities: ['text-to-image'],
  params: { type: 'object', properties: {} },
  defaults: { width: 512, height: 512, steps: 20, guidance: 7.5 },
  requirement: null,
};

const PROVIDER: ProviderInfo = {
  id: 'mock-local',
  displayName: 'Mock Local',
  kind: 'local',
  requiresKey: false,
  capabilities: ['text-to-image'],
  models: [{ id: MODEL.id, name: MODEL.name, capability: 'text-to-image' }],
  key: null,
  status: 'ready',
  verification: 'mock',
};

const PROFILE: HardwareProfile = {
  cpu: { model: 'Test CPU', vendor: 'Test', physicalCores: 4, threads: 8, arch: 'x64' },
  memory: { totalGb: 16, freeGb: 8 },
  gpus: [],
  disk: { modelsDirFreeGb: 50 },
  os: { platform: 'win32', release: '10' },
  tier: 'mid',
  warnings: [],
};

beforeEach(() => {
  localStorage.clear();
  FakeEventSource.reset();
  api.models.mockReset();
  api.providers.mockResolvedValue([PROVIDER]);
  api.jobs.mockResolvedValue([]);
  api.assets.mockResolvedValue([]);
  api.systemProfile.mockResolvedValue(PROFILE);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('useStudio initialization', () => {
  it('preserves fields entered while the catalog is loading', async () => {
    let resolveModels!: (models: ModelInfo[]) => void;
    api.models.mockReturnValue(
      new Promise<ModelInfo[]>((resolve) => {
        resolveModels = resolve;
      }),
    );
    const { result } = renderHook(() => useStudio());

    act(() => {
      result.current.update({
        prompt: 'A quiet harbor',
        negativePrompt: 'blur',
        seed: 42,
        batchCount: 2,
        cinema: { shotType: 'close-up' },
      });
    });
    expect(result.current.models.ready).toBe(false);

    await act(async () => {
      resolveModels([MODEL]);
    });
    await waitFor(() => expect(result.current.selectedModel?.id).toBe(MODEL.id));

    expect(result.current.settings).toMatchObject({
      modelId: MODEL.id,
      prompt: 'A quiet harbor',
      negativePrompt: 'blur',
      seed: 42,
      batchCount: 2,
      cinema: { shotType: 'close-up' },
      params: { steps: 20, guidance: 7.5 },
    });
  });
});
