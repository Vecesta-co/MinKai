import { useCallback, useEffect, useState } from 'react';
import type { HardwareProfile } from '@minkai/shared';
import { createApiClient } from './api-client';

export const HARDWARE_CHANGED_EVENT = 'minkai:hardware-changed';

export type HardwareState =
  | { kind: 'loading' }
  | { kind: 'ready'; profile: HardwareProfile }
  | { kind: 'error'; message: string };

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Unknown error';
}

export function useHardwareProfile(): {
  state: HardwareState;
  refresh: () => Promise<void>;
  refreshing: boolean;
} {
  const [state, setState] = useState<HardwareState>({ kind: 'loading' });
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async (): Promise<void> => {
    try {
      const profile = await createApiClient().systemProfile();
      setState({ kind: 'ready', profile });
    } catch (error) {
      setState({ kind: 'error', message: errorMessage(error) });
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // Other surfaces (top-bar chip) re-sync when any instance refreshes.
  useEffect(() => {
    const onChanged = (): void => {
      void load();
    };
    window.addEventListener(HARDWARE_CHANGED_EVENT, onChanged);
    return () => window.removeEventListener(HARDWARE_CHANGED_EVENT, onChanged);
  }, [load]);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      const profile = await createApiClient().refreshSystem();
      setState({ kind: 'ready', profile });
      window.dispatchEvent(new Event(HARDWARE_CHANGED_EVENT));
    } catch (error) {
      setState({ kind: 'error', message: errorMessage(error) });
    } finally {
      setRefreshing(false);
    }
  }, []);

  return { state, refresh, refreshing };
}
