import { useCallback, useEffect, useState } from 'react';
import type { ModelInfo, ProviderInfo } from '@minkai/shared';
import { createApiClient } from './api-client';
import { modelSupportsMode } from './studio-request';
import type { StudioMode } from './studio-settings';

export interface StudioModels {
  models: ModelInfo[];
  providers: ProviderInfo[];
  ready: boolean;
  error: string | null;
  reload: () => Promise<void>;
  providerFor: (model: ModelInfo) => ProviderInfo | undefined;
  modelAvailable: (model: ModelInfo) => boolean;
  modeModels: (mode: StudioMode) => ModelInfo[];
}

export function useStudioModels(): StudioModels {
  const [models, setModels] = useState<ModelInfo[]>([]);
  const [providers, setProviders] = useState<ProviderInfo[]>([]);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async (): Promise<void> => {
    try {
      const client = createApiClient();
      const [nextModels, nextProviders] = await Promise.all([client.models(), client.providers()]);
      setModels(nextModels);
      setProviders(nextProviders);
      setError(null);
      setReady(true);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not load models');
      setReady(true);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const providerFor = useCallback(
    (model: ModelInfo): ProviderInfo | undefined =>
      providers.find((provider) => provider.id === model.provider),
    [providers],
  );

  const modelAvailable = useCallback(
    (model: ModelInfo): boolean => {
      const provider = providerFor(model);
      if (!provider) return false;
      return !provider.requiresKey || provider.status === 'ready';
    },
    [providerFor],
  );

  const modeModels = useCallback(
    (mode: StudioMode): ModelInfo[] =>
      models
        .filter((model) => modelSupportsMode(model, mode))
        .sort(
          (a, b) =>
            Number(modelAvailable(b)) - Number(modelAvailable(a)) || a.name.localeCompare(b.name),
        ),
    [models, modelAvailable],
  );

  return { models, providers, ready, error, reload, providerFor, modelAvailable, modeModels };
}
