import { useCallback, useEffect, useState } from 'react';
import type { ComfyStatus, ProviderSettings } from '@minkai/shared';
import { createApiClient } from './api-client';

export interface ComfyState {
  status: ComfyStatus | null;
  settings: ProviderSettings;
  loading: boolean;
  error: string | null;
  reload: () => Promise<void>;
  saveSettings: (settings: ProviderSettings) => Promise<void>;
}

// Discovery + connection settings for the local ComfyUI panel. Saving settings
// re-runs discovery so reachability reflects the new base URL immediately.
export function useComfyStatus(): ComfyState {
  const [status, setStatus] = useState<ComfyStatus | null>(null);
  const [settings, setSettings] = useState<ProviderSettings>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async (): Promise<void> => {
    setLoading(true);
    try {
      const client = createApiClient();
      const [nextStatus, nextSettings] = await Promise.all([
        client.comfyStatus(),
        client.providerSettings('comfyui'),
      ]);
      setStatus(nextStatus);
      setSettings(nextSettings);
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not reach the ComfyUI bridge');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const saveSettings = useCallback(
    async (next: ProviderSettings): Promise<void> => {
      await createApiClient().saveProviderSettings('comfyui', next);
      await reload();
    },
    [reload],
  );

  return { status, settings, loading, error, reload, saveSettings };
}
