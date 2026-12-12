import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import type { AppRunResult, Asset } from '@minkai/shared';
import { Badge, Button, Card, CardContent, Skeleton } from '@minkai/ui';
import { AssetMedia } from '@/components/studio/asset-media';
import { createApiClient } from '@/lib/api-client';

export function AppResults({ result }: { result: AppRunResult }) {
  const navigate = useNavigate();
  const [assets, setAssets] = useState<Asset[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const assetIds = useMemo(
    () => [...new Set(Object.values(result.values).flatMap((value) => value.assetIds ?? []))],
    [result.values],
  );
  const prompt = useMemo(
    () =>
      Object.values(result.values)
        .map((value) => value.text)
        .find((text) => typeof text === 'string' && text.length > 0) ?? 'App result',
    [result.values],
  );

  useEffect(() => {
    let active = true;
    if (assetIds.length === 0) return;
    setLoading(true);
    setError(null);
    const api = createApiClient();
    Promise.all(assetIds.map((id) => api.getAsset(id)))
      .then((loaded) => {
        if (active) setAssets(loaded);
      })
      .catch((caught: unknown) => {
        if (active)
          setError(caught instanceof Error ? caught.message : 'Could not load App results.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [assetIds]);

  return (
    <Card>
      <CardContent className="flex flex-col gap-4">
        <div className="flex items-center gap-2">
          <h3 className="font-semibold">Run result</h3>
          <Badge
            variant={
              result.status === 'succeeded'
                ? 'default'
                : result.status === 'failed'
                  ? 'destructive'
                  : 'secondary'
            }
          >
            {result.status}
          </Badge>
        </div>
        {result.status === 'canceled' ? (
          <p role="status" className="text-sm text-muted-foreground">
            This run was canceled.
          </p>
        ) : null}
        {Object.keys(result.errors).length > 0 ? (
          <div
            role="alert"
            className="rounded-lg border border-destructive/40 bg-destructive/5 p-3"
          >
            {Object.entries(result.errors).map(([nodeId, message]) => (
              <p key={nodeId} className="text-sm">
                <span className="font-medium">{nodeId}: </span>
                {message}
              </p>
            ))}
          </div>
        ) : null}
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}
        {loading ? <Skeleton className="aspect-video w-full" /> : null}
        {assets.length > 0 ? (
          <div className="grid gap-3 sm:grid-cols-2">
            {assets.map((asset) => (
              <AssetMedia
                key={asset.id}
                asset={asset}
                alt={prompt}
                variant="full"
                className="w-full rounded-lg border"
              />
            ))}
          </div>
        ) : null}
        <details className="text-sm">
          <summary className="cursor-pointer font-medium">Node details</summary>
          <ul className="mt-2 space-y-1">
            {Object.entries(result.statuses).map(([nodeId, status]) => (
              <li key={nodeId} className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs">{nodeId}</span>
                <Badge variant="outline">{status}</Badge>
              </li>
            ))}
          </ul>
        </details>
        <Button
          variant="outline"
          size="sm"
          className="self-start"
          onClick={() => navigate('/library')}
        >
          Open Library
        </Button>
      </CardContent>
    </Card>
  );
}
