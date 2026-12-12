import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Asset, Job } from '@minkai/shared';
import { toast } from '@minkai/ui';
import { createApiClient } from './api-client';
import { useJobEvents } from './use-job-events';

export interface GalleryItem {
  asset: Asset;
  job: Job | null;
}

const UNDO_MS = 5000;
const HISTORY_LIMIT = 100;

function byNewest(a: { createdAt: string }, b: { createdAt: string }): number {
  return a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0;
}

function mergeAssets(existing: Asset[], incoming: Asset[]): Asset[] {
  const map = new Map(existing.map((asset) => [asset.id, asset]));
  for (const asset of incoming) map.set(asset.id, asset);
  return [...map.values()].sort(byNewest);
}

export interface StudioHistory {
  jobs: Job[];
  assets: Asset[];
  galleryItems: GalleryItem[];
  activeJobs: Job[];
  loading: boolean;
  error: string | null;
  ingest: (job: Job) => void;
  refresh: () => Promise<void>;
  favorite: (id: string, value: boolean) => Promise<void>;
  remove: (id: string) => void;
}

export function useStudioHistory(): StudioHistory {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [assets, setAssets] = useState<Asset[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const pendingDeletes = useRef(new Map<string, { asset: Asset; timer: number }>());

  const refresh = useCallback(async (): Promise<void> => {
    setLoading(true);
    try {
      const client = createApiClient();
      const [nextJobs, nextAssets] = await Promise.all([
        client.jobs({ limit: HISTORY_LIMIT }),
        client.assets(),
      ]);
      setJobs([...nextJobs].sort(byNewest));
      // A refresh inside the undo window must not resurrect a pending delete.
      setAssets(
        [...nextAssets].filter((asset) => !pendingDeletes.current.has(asset.id)).sort(byNewest),
      );
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not load history');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
    const pending = pendingDeletes.current;
    return () => {
      for (const { timer } of pending.values()) clearTimeout(timer);
      pending.clear();
    };
  }, [refresh]);

  const ingest = useCallback((job: Job): void => {
    setJobs((prev) => [job, ...prev.filter((entry) => entry.id !== job.id)].sort(byNewest));
  }, []);

  const handleJob = useCallback((job: Job): void => {
    setJobs((prev) => [job, ...prev.filter((entry) => entry.id !== job.id)].sort(byNewest));
    if (job.status === 'succeeded') {
      createApiClient()
        .assets(job.id)
        .then((fetched) =>
          setAssets((prev) =>
            mergeAssets(
              prev,
              fetched.filter((asset) => !pendingDeletes.current.has(asset.id)),
            ),
          ),
        )
        .catch(() => toast.error('Could not load the new images.'));
    }
  }, []);
  useJobEvents(handleJob);

  const favorite = useCallback(async (id: string, value: boolean): Promise<void> => {
    setAssets((prev) =>
      prev.map((asset) => (asset.id === id ? { ...asset, favorite: value } : asset)),
    );
    try {
      await createApiClient().setFavorite(id, value);
    } catch {
      setAssets((prev) =>
        prev.map((asset) => (asset.id === id ? { ...asset, favorite: !value } : asset)),
      );
      toast.error('Could not update favorite.');
    }
  }, []);

  // Deferred delete: hide immediately, commit after the undo window so a click
  // on Undo restores the asset without re-uploading bytes.
  const remove = useCallback(
    (id: string): void => {
      const asset = assets.find((entry) => entry.id === id);
      if (!asset || pendingDeletes.current.has(id)) return;
      setAssets((prev) => prev.filter((entry) => entry.id !== id));
      const timer = window.setTimeout(() => {
        pendingDeletes.current.delete(id);
        createApiClient()
          .deleteAsset(id)
          .catch(() => {
            setAssets((current) => mergeAssets(current, [asset]));
            toast.error('Could not delete the image.');
          });
      }, UNDO_MS);
      pendingDeletes.current.set(id, { asset, timer });
      toast('Image deleted', {
        action: {
          label: 'Undo',
          onClick: () => {
            const pending = pendingDeletes.current.get(id);
            if (!pending) return;
            clearTimeout(pending.timer);
            pendingDeletes.current.delete(id);
            setAssets((current) => mergeAssets(current, [pending.asset]));
          },
        },
      });
    },
    [assets],
  );

  const galleryItems = useMemo<GalleryItem[]>(() => {
    const jobById = new Map(jobs.map((job) => [job.id, job]));
    return assets
      .filter((asset) => asset.jobId !== null)
      .map((asset) => ({ asset, job: asset.jobId ? (jobById.get(asset.jobId) ?? null) : null }));
  }, [assets, jobs]);

  const activeJobs = useMemo(
    () => jobs.filter((job) => job.status === 'queued' || job.status === 'running'),
    [jobs],
  );

  return {
    jobs,
    assets,
    galleryItems,
    activeJobs,
    loading,
    error,
    ingest,
    refresh,
    favorite,
    remove,
  };
}
