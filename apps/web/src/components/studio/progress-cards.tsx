import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  Clock,
  Coins,
  Loader2,
  RotateCcw,
  X,
} from 'lucide-react';
import type { Asset, GenerationCost, Job, JobStatus } from '@minkai/shared';
import { Badge, Button, Card, cn } from '@minkai/ui';
import { describeError } from '@/lib/provider-error';
import { AssetMedia } from './asset-media';

const STATUS_LABELS: Record<JobStatus, string> = {
  queued: 'Queued',
  running: 'Generating',
  succeeded: 'Done',
  failed: 'Failed',
  canceled: 'Canceled',
};

const STATUS_ICON: Record<JobStatus, typeof Clock> = {
  queued: Clock,
  running: Loader2,
  succeeded: CheckCircle2,
  failed: AlertTriangle,
  canceled: Ban,
};

function promptOf(job: Job): string {
  return typeof job.input.prompt === 'string' ? job.input.prompt : '';
}

function CostHint({ cost }: { cost: GenerationCost }) {
  return (
    <Badge variant="secondary" title="Provider-reported estimate — not a billing guarantee.">
      <Coins aria-hidden /> {cost.amount} {cost.currency}
    </Badge>
  );
}

function JobCard({
  job,
  assets,
  modelName,
  onCancel,
  onRetry,
  onReuse,
  onDismiss,
  onFixKey,
  onSwitchModel,
}: {
  job: Job;
  assets: Asset[];
  modelName: (id: string) => string;
  onCancel: (id: string) => void;
  onRetry: (job: Job) => void;
  onReuse: (job: Job) => void;
  onDismiss: (id: string) => void;
  onFixKey: () => void;
  onSwitchModel: () => void;
}) {
  const Icon = STATUS_ICON[job.status];
  const active = job.status === 'queued' || job.status === 'running';
  const prompt = promptOf(job);
  const results = assets.filter((asset) => asset.jobId === job.id);
  const guidance = describeError(job.errorCode, job.error);
  const actionClick =
    guidance.action === 'fix-key'
      ? onFixKey
      : guidance.action === 'switch-model'
        ? onSwitchModel
        : () => onRetry(job);

  return (
    <Card className="overflow-hidden">
      <div className="flex items-center gap-2 border-b bg-secondary/30 px-4 py-2.5">
        <Icon
          aria-hidden
          className={cn(
            'size-4 shrink-0',
            job.status === 'running' && 'animate-spin text-primary',
            job.status === 'failed' && 'text-destructive',
          )}
        />
        <span className="truncate text-sm font-medium">{modelName(job.modelId)}</span>
        <Badge
          variant={
            job.status === 'failed'
              ? 'destructive'
              : job.status === 'succeeded'
                ? 'default'
                : 'secondary'
          }
        >
          {STATUS_LABELS[job.status]}
        </Badge>
        {job.cost ? <CostHint cost={job.cost} /> : null}
        <Button
          variant="ghost"
          size="icon"
          className="ml-auto size-7"
          aria-label="Dismiss"
          onClick={() => onDismiss(job.id)}
        >
          <X aria-hidden />
        </Button>
      </div>

      <div className="flex flex-col gap-3 p-4">
        {prompt ? <p className="line-clamp-2 text-sm text-muted-foreground">{prompt}</p> : null}

        {active ? (
          <>
            <div
              role="progressbar"
              aria-label="Generation progress"
              aria-valuenow={Math.round(job.progress * 100)}
              aria-valuemin={0}
              aria-valuemax={100}
              className="h-2 w-full overflow-hidden rounded-full bg-secondary"
            >
              <div
                className="h-full rounded-full bg-primary transition-all"
                style={{ width: `${Math.round(job.progress * 100)}%` }}
              />
            </div>
            <Button
              variant="outline"
              size="sm"
              className="self-start"
              onClick={() => onCancel(job.id)}
            >
              Cancel
            </Button>
          </>
        ) : null}

        {job.status === 'succeeded' ? (
          <>
            {results.length > 0 ? (
              <div className={cn('grid gap-2', results.length > 1 ? 'grid-cols-2' : 'grid-cols-1')}>
                {results.map((asset) => (
                  <AssetMedia
                    key={asset.id}
                    asset={asset}
                    alt={prompt || 'Generated result'}
                    variant="full"
                    className="w-full rounded-lg border"
                  />
                ))}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">Saved to your gallery.</p>
            )}
            <Button variant="ghost" size="sm" className="self-start" onClick={() => onReuse(job)}>
              <RotateCcw aria-hidden /> Reuse settings
            </Button>
          </>
        ) : null}

        {job.status === 'failed' || job.status === 'canceled' ? (
          <>
            <div
              role="alert"
              className="rounded-lg border border-destructive/40 bg-destructive/5 p-3"
            >
              <p className="text-sm font-medium text-destructive">{guidance.title}</p>
              <p className="mt-0.5 text-sm text-muted-foreground">{guidance.message}</p>
              {guidance.detail ? (
                <p className="mt-1 font-mono text-xs text-muted-foreground">{guidance.detail}</p>
              ) : null}
            </div>
            <div className="flex flex-wrap gap-2">
              {guidance.action !== 'none' ? (
                <Button size="sm" onClick={actionClick}>
                  {guidance.actionLabel}
                </Button>
              ) : null}
              {job.status === 'canceled' ? (
                <Button size="sm" variant="outline" onClick={() => onRetry(job)}>
                  Retry
                </Button>
              ) : null}
              <Button size="sm" variant="ghost" onClick={() => onReuse(job)}>
                <RotateCcw aria-hidden /> Reuse settings
              </Button>
            </div>
          </>
        ) : null}
      </div>
    </Card>
  );
}

export function ProgressCards({
  jobs,
  assets,
  modelName,
  onCancel,
  onRetry,
  onReuse,
  onDismiss,
  onClearFinished,
  onFixKey,
  onSwitchModel,
}: {
  jobs: Job[];
  assets: Asset[];
  modelName: (id: string) => string;
  onCancel: (id: string) => void;
  onRetry: (job: Job) => void;
  onReuse: (job: Job) => void;
  onDismiss: (id: string) => void;
  onClearFinished: () => void;
  onFixKey: () => void;
  onSwitchModel: () => void;
}) {
  if (jobs.length === 0) return null;
  const finished = jobs.filter((job) => job.status !== 'queued' && job.status !== 'running');
  return (
    <section aria-label="Active generations" className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
          Generations
        </h2>
        {finished.length > 0 ? (
          <Button variant="ghost" size="sm" onClick={onClearFinished}>
            Clear finished
          </Button>
        ) : null}
      </div>
      {jobs.map((job) => (
        <JobCard
          key={job.id}
          job={job}
          assets={assets}
          modelName={modelName}
          onCancel={onCancel}
          onRetry={onRetry}
          onReuse={onReuse}
          onDismiss={onDismiss}
          onFixKey={onFixKey}
          onSwitchModel={onSwitchModel}
        />
      ))}
    </section>
  );
}
