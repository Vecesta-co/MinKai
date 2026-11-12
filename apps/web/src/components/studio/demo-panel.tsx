import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { ImageOff, Sparkles } from 'lucide-react';
import type { Asset, Job, JobStatus, ModelInfo } from '@minkai/shared';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  Label,
  Skeleton,
  toast,
} from '@minkai/ui';
import { createApiClient } from '@/lib/api-client';
import { useJobEvents } from '@/lib/use-job-events';

const STATUS_LABELS: Record<JobStatus, string> = {
  queued: 'Queued',
  running: 'Generating',
  succeeded: 'Done',
  failed: 'Failed',
  canceled: 'Canceled',
};

const TEXTAREA_CLASS =
  'flex min-h-24 w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm transition-colors placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50';

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Something went wrong';
}

export function DemoPanel() {
  const [models, setModels] = useState<ModelInfo[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [modelId, setModelId] = useState('');
  const [prompt, setPrompt] = useState('');
  const [job, setJob] = useState<Job | null>(null);
  const [assets, setAssets] = useState<Asset[]>([]);
  const [generating, setGenerating] = useState(false);
  const activeJobId = useRef<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    createApiClient()
      .models()
      .then((all) => {
        if (cancelled) return;
        const imageModels = all.filter((model) => model.capabilities.includes('text-to-image'));
        setModels(imageModels);
        setModelId((current) => current || (imageModels[0]?.id ?? ''));
      })
      .catch((error: unknown) => {
        if (!cancelled) setLoadError(errorMessage(error));
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleJob = useCallback((next: Job): void => {
    if (next.id !== activeJobId.current) return;
    setJob(next);
    if (next.status === 'succeeded') {
      setGenerating(false);
      createApiClient()
        .assets(next.id)
        .then(setAssets)
        .catch(() => toast.error('Could not load the generated image.'));
    } else if (next.status === 'failed' || next.status === 'canceled') {
      setGenerating(false);
    }
  }, []);
  useJobEvents(handleJob);

  const selected = models?.find((model) => model.id === modelId) ?? null;

  const generate = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    if (!selected) return;
    const trimmed = prompt.trim();
    if (trimmed.length === 0) {
      toast.error('Describe what you want to create.');
      return;
    }
    setGenerating(true);
    setAssets([]);
    setJob(null);
    try {
      const created = await createApiClient().createJob({
        providerId: selected.provider,
        modelId: selected.id,
        capability: 'text-to-image',
        prompt: trimmed,
        params: selected.defaults,
        inputs: [],
      });
      activeJobId.current = created.id;
      setJob(created);
    } catch (error) {
      setGenerating(false);
      toast.error(errorMessage(error));
    }
  };

  const cancel = async (): Promise<void> => {
    if (!job) return;
    try {
      await createApiClient().cancelJob(job.id);
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  if (loadError !== null) {
    return (
      <Card className="max-w-xl">
        <CardHeader>
          <CardTitle>Could not load models</CardTitle>
        </CardHeader>
        <CardContent>
          <div role="alert" className="rounded-lg border border-destructive/40 p-3 text-sm text-destructive">
            {loadError}
          </div>
        </CardContent>
      </Card>
    );
  }

  if (models === null) {
    return (
      <div className="flex flex-col gap-4" role="status" aria-label="Loading models">
        <Skeleton className="h-72" />
      </div>
    );
  }

  if (models.length === 0) {
    return (
      <EmptyState
        icon={ImageOff}
        title="No image models available"
        description="Connect a provider that serves a text-to-image model, then come back to create."
      />
    );
  }

  const active = job !== null && (job.status === 'queued' || job.status === 'running');

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Create an image</CardTitle>
          <CardDescription>
            Demo mode runs on the built-in Mock provider — no keys, GPU, or network needed.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={(event) => void generate(event)} className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="demo-model">Model</Label>
              <select
                id="demo-model"
                value={modelId}
                onChange={(event) => setModelId(event.target.value)}
                className="h-9 rounded-md border border-input bg-transparent px-3 text-sm focus-visible:outline-2 focus-visible:outline-ring"
              >
                {models.map((model) => (
                  <option key={model.id} value={model.id}>
                    {model.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="demo-prompt">Prompt</Label>
              <textarea
                id="demo-prompt"
                className={TEXTAREA_CLASS}
                placeholder="A serene mountain lake at sunrise, soft mist, cinematic light"
                value={prompt}
                onChange={(event) => setPrompt(event.target.value)}
              />
            </div>
            <div className="flex gap-2">
              <Button type="submit" disabled={generating || selected === null}>
                <Sparkles aria-hidden />
                {generating ? 'Generating…' : 'Generate'}
              </Button>
              {active && (
                <Button type="button" variant="outline" onClick={() => void cancel()}>
                  Cancel
                </Button>
              )}
            </div>
          </form>
        </CardContent>
      </Card>

      <Card className="flex flex-col">
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="text-base">Result</CardTitle>
            {job && <Badge variant={job.status === 'failed' ? 'destructive' : 'secondary'}>{STATUS_LABELS[job.status]}</Badge>}
          </div>
        </CardHeader>
        <CardContent className="flex flex-1 flex-col gap-4">
          {job && active && (
            <div
              role="progressbar"
              aria-label="Generation progress"
              aria-valuenow={Math.round(job.progress * 100)}
              aria-valuemin={0}
              aria-valuemax={100}
              className="h-2 w-full overflow-hidden rounded-full bg-secondary"
            >
              <div className="h-full bg-primary transition-all" style={{ width: `${Math.round(job.progress * 100)}%` }} />
            </div>
          )}
          {job?.status === 'failed' && (
            <div role="alert" className="rounded-lg border border-destructive/40 p-3 text-sm text-destructive">
              {job.error ?? 'Generation failed.'}
            </div>
          )}
          {assets.length > 0 ? (
            <div className="grid gap-3">
              {assets.map((asset) => (
                <img
                  key={asset.id}
                  src={`/api/assets/${asset.id}/file`}
                  alt={prompt.trim() || 'Generated image'}
                  width={asset.width ?? undefined}
                  height={asset.height ?? undefined}
                  className="w-full rounded-lg border"
                />
              ))}
            </div>
          ) : (
            !active && (
              <p className="text-sm text-muted-foreground">
                Your generated image will appear here.
              </p>
            )
          )}
        </CardContent>
      </Card>
    </div>
  );
}