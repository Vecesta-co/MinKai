import { useEffect, useState } from 'react';
import { liveStatsSchema, type LiveStats } from '@minkai/shared';
import { SYSTEM_LIVE_PATH } from './api-client';

export function useLiveStats(): LiveStats | null {
  const [stats, setStats] = useState<LiveStats | null>(null);

  useEffect(() => {
    const source = new EventSource(SYSTEM_LIVE_PATH);
    const onStats = (event: MessageEvent): void => {
      try {
        const parsed = liveStatsSchema.safeParse(JSON.parse(String(event.data)));
        if (parsed.success) setStats(parsed.data);
      } catch {
        // Malformed SSE payloads are ignored; the next tick replaces them.
      }
    };
    source.addEventListener('stats', onStats);
    return () => {
      source.removeEventListener('stats', onStats);
      source.close();
    };
  }, []);

  return stats;
}
