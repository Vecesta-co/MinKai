import { Cpu } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { Health } from '@minkai/shared';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, EmptyState, Skeleton, cn } from '@minkai/ui';
import { createApiClient } from '@/lib/api-client';

type ConnectionState =
  | { kind: 'loading' }
  | { kind: 'healthy'; health: Health }
  | { kind: 'error'; message: string };

export function SystemPage() {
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
    <div className="flex flex-col gap-6">
      <Card className="max-w-xl">
        <CardHeader>
          <CardTitle>Local server</CardTitle>
          <CardDescription>MinKai runs entirely on 127.0.0.1.</CardDescription>
        </CardHeader>
        <CardContent>
          {state.kind === 'loading' ? (
            <div className="flex flex-col gap-2" role="status" aria-label="Checking server health">
              <Skeleton className="h-4 w-48" />
              <Skeleton className="h-4 w-32" />
            </div>
          ) : (
            <div
              role="status"
              className={cn(
                'flex items-center gap-2 rounded-lg border p-3 text-sm',
                state.kind === 'healthy' && 'border-primary/40 text-foreground',
                state.kind === 'error' && 'border-destructive/40 text-destructive',
              )}
            >
              <span
                aria-hidden
                className={cn(
                  'size-2 shrink-0 rounded-full',
                  state.kind === 'healthy' ? 'bg-primary' : 'bg-destructive',
                )}
              />
              {state.kind === 'healthy'
                ? `Server healthy — v${state.health.version} · up ${state.health.uptimeSeconds}s`
                : `Server unreachable — ${state.message}`}
            </div>
          )}
        </CardContent>
      </Card>
      <EmptyState
        icon={Cpu}
        title="Hardware report coming soon"
        description="MinKai will detect your CPU, RAM, GPU, and VRAM, then tell you which local models will run before you try them."
        className="max-w-xl"
      />
    </div>
  );
}