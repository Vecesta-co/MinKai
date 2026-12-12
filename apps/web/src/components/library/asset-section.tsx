import { useMemo, useState } from 'react';
import { Download, Star, Trash2 } from 'lucide-react';
import type { Asset, Job } from '@minkai/shared';
import { Badge, Button, toast } from '@minkai/ui';
import { AssetMedia } from '@/components/studio/asset-media';
import { createApiClient } from '@/lib/api-client';

function formatBytes(bytes: number | null): string {
  if (bytes === null) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function AssetSection({
  assets,
  jobs,
  query,
  onChanged,
}: {
  assets: Asset[];
  jobs: Job[];
  query: string;
  onChanged: (assets: Asset[]) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const jobMap = useMemo(() => new Map(jobs.map((job) => [job.id, job])), [jobs]);
  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return assets.filter((asset) => {
      const job = asset.jobId ? jobMap.get(asset.jobId) : undefined;
      const prompt = typeof job?.input.prompt === 'string' ? job.input.prompt : '';
      return (
        !needle ||
        [asset.id, asset.kind, asset.mimeType, prompt, job?.modelId ?? ''].some((value) =>
          value.toLowerCase().includes(needle),
        )
      );
    });
  }, [assets, jobMap, query]);

  async function favorite(asset: Asset): Promise<void> {
    setBusy(true);
    try {
      const updated = await createApiClient().setFavorite(asset.id, !asset.favorite);
      onChanged(assets.map((entry) => (entry.id === updated.id ? updated : entry)));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not update this asset.');
    } finally {
      setBusy(false);
    }
  }

  async function remove(asset: Asset): Promise<void> {
    if (!window.confirm('Delete this asset? This cannot be undone.')) return;
    setBusy(true);
    try {
      await createApiClient().deleteAsset(asset.id);
      onChanged(assets.filter((entry) => entry.id !== asset.id));
      toast.success('Asset deleted.');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not delete this asset.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-label="Assets" className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <h2 className="text-lg font-semibold">Assets</h2>
        <Badge variant="secondary">{visible.length}</Badge>
      </div>
      {error ? (
        <div
          role="alert"
          className="rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive"
        >
          {error}
        </div>
      ) : null}
      {visible.length === 0 ? (
        <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
          No assets match. Generated images and videos are stored locally.
        </p>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
          {visible.map((asset) => {
            const job = asset.jobId ? jobMap.get(asset.jobId) : undefined;
            const prompt =
              typeof job?.input.prompt === 'string' ? job.input.prompt : `${asset.kind} asset`;
            return (
              <article key={asset.id} className="overflow-hidden rounded-xl border bg-card">
                <div className="relative aspect-square bg-secondary">
                  <AssetMedia asset={asset} alt={prompt} className="size-full" />
                  <Button
                    variant="ghost"
                    size="icon"
                    className="absolute left-2 top-2 size-8 bg-black/55 text-white hover:bg-black/75 hover:text-white"
                    aria-label={`${asset.favorite ? 'Unfavorite' : 'Favorite'} asset ${asset.id}`}
                    aria-pressed={asset.favorite}
                    disabled={busy}
                    onClick={() => void favorite(asset)}
                  >
                    <Star
                      aria-hidden
                      className={asset.favorite ? 'fill-current text-amber-400' : ''}
                    />
                  </Button>
                </div>
                <div className="flex flex-col gap-2 p-2">
                  <p className="line-clamp-2 text-xs font-medium">{prompt}</p>
                  <p className="text-[10px] text-muted-foreground">
                    {job?.modelId ?? asset.kind} · {formatBytes(asset.bytes)}
                  </p>
                  <div className="flex gap-1">
                    <a
                      href={`/api/assets/${asset.id}/file`}
                      download
                      aria-label={`Download asset ${asset.id}`}
                      className="inline-flex size-8 items-center justify-center rounded-md hover:bg-accent"
                    >
                      <Download aria-hidden className="size-4" />
                    </a>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-8"
                      aria-label={`Delete asset ${asset.id}`}
                      disabled={busy}
                      onClick={() => void remove(asset)}
                    >
                      <Trash2 aria-hidden className="size-4" />
                    </Button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
