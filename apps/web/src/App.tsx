import { useEffect, useState } from 'react';
import type { Health } from '@minkai/shared';
import { createApiClient } from '@/lib/api-client';
import { cn } from '@/lib/utils';

type ConnectionState =
  { kind: 'loading' } | { kind: 'healthy'; health: Health } | { kind: 'error'; message: string };

export default function App() {
  const [state, setState] = useState<ConnectionState>({ kind: 'loading' });

  useEffect(() => {
    const client = createApiClient();
    let cancelled = false;
    client
      .bootstrap()
      .then(() => client.health())
      .then((health) => {
        if (!cancelled) setState({ kind: 'healthy', health });
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setState({
            kind: 'error',
            message: error instanceof Error ? error.message : 'Unknown error',
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <main className="bg-background text-foreground flex min-h-screen items-center justify-center p-8">
      <div className="border-border bg-card w-full max-w-md rounded-xl border p-8 shadow-sm">
        <h1 className="text-2xl font-semibold tracking-tight">MinKai</h1>
        <p className="text-muted-foreground mt-1 text-sm">Your models. Your keys. Your machine.</p>
        <div
          role="status"
          className={cn(
            'mt-6 flex items-center gap-2 rounded-lg border p-3 text-sm',
            state.kind === 'healthy' && 'border-green-500/40 text-green-600 dark:text-green-400',
            state.kind === 'error' && 'border-destructive/40 text-destructive',
            state.kind === 'loading' && 'text-muted-foreground',
          )}
        >
          <span
            className={cn(
              'h-2 w-2 shrink-0 rounded-full',
              state.kind === 'healthy' && 'bg-green-500',
              state.kind === 'error' && 'bg-destructive',
              state.kind === 'loading' && 'bg-muted-foreground animate-pulse',
            )}
          />
          {state.kind === 'loading' && 'Connecting to server…'}
          {state.kind === 'healthy' &&
            `Server healthy — v${state.health.version} · up ${state.health.uptimeSeconds}s`}
          {state.kind === 'error' && `Server unreachable — ${state.message}`}
        </div>
      </div>
    </main>
  );
}
