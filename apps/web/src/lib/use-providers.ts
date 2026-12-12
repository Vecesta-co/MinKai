import { useCallback, useEffect, useState } from 'react';
import type { ProviderInfo } from '@minkai/shared';
import { createApiClient } from './api-client';

export type ProvidersState =
  | { kind: 'loading' }
  | { kind: 'ready'; providers: ProviderInfo[] }
  | { kind: 'error'; message: string };

export function useProviders(): { state: ProvidersState; reload: () => Promise<void> } {
  const [state, setState] = useState<ProvidersState>({ kind: 'loading' });

  const load = useCallback(async (): Promise<void> => {
    try {
      const providers = await createApiClient().providers();
      setState({ kind: 'ready', providers });
    } catch (error) {
      setState({
        kind: 'error',
        message: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return { state, reload: load };
}
