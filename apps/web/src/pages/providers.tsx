import { RefreshCw } from 'lucide-react';
import { Button, Card, CardContent, CardHeader, CardTitle, Skeleton } from '@minkai/ui';
import { useProviders } from '@/lib/use-providers';
import { ComfyPanel } from '@/components/providers/comfy-panel';
import { ProviderCard } from '@/components/providers/provider-card';

export function ProvidersPage() {
  const { state, reload } = useProviders();

  if (state.kind === 'loading') {
    return (
      <div className="flex flex-col gap-6" role="status" aria-label="Loading providers">
        <Skeleton className="h-6 w-40" />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <Skeleton className="h-64" />
          <Skeleton className="h-64" />
          <Skeleton className="h-64" />
        </div>
      </div>
    );
  }

  if (state.kind === 'error') {
    return (
      <Card className="max-w-xl">
        <CardHeader>
          <CardTitle>Could not load providers</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div
            role="alert"
            className="rounded-lg border border-destructive/40 p-3 text-sm text-destructive"
          >
            {state.message}
          </div>
          <Button variant="outline" onClick={() => void reload()}>
            <RefreshCw aria-hidden />
            Try again
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h2 className="text-lg font-semibold">Providers</h2>
        <p className="text-sm text-muted-foreground">
          Bring your own compute: hosted APIs with your own keys, local models, or any
          OpenAI-compatible endpoint. Keys are stored write-only and never shown again.
        </p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {state.providers.map((provider) => (
          <ProviderCard key={provider.id} provider={provider} onChanged={reload} />
        ))}
      </div>
      <ComfyPanel />
    </div>
  );
}
