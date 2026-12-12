import { Cpu, RefreshCw, TriangleAlert } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  Skeleton,
} from '@minkai/ui';
import { TIER_LABELS } from '@/lib/hardware';
import { useHardwareProfile } from '@/lib/use-hardware-profile';
import { CpuCard, GpuCard, MemoryCard, StorageCard } from '@/components/system/hardware-cards';
import { FitList } from '@/components/system/fit-list';
import { OverrideForm } from '@/components/system/override-form';

export function SystemPage() {
  const { state, refresh, refreshing } = useHardwareProfile();

  if (state.kind === 'loading') {
    return (
      <div className="flex flex-col gap-6" role="status" aria-label="Detecting hardware">
        <div className="flex items-center gap-3">
          <Skeleton className="h-6 w-32" />
          <Skeleton className="h-6 w-20" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <Skeleton className="h-40" />
          <Skeleton className="h-40" />
          <Skeleton className="h-40" />
        </div>
        <Skeleton className="h-64" />
      </div>
    );
  }

  if (state.kind === 'error') {
    return (
      <Card className="max-w-xl">
        <CardHeader>
          <CardTitle>Hardware detection failed</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div
            role="alert"
            className="rounded-lg border border-destructive/40 p-3 text-sm text-destructive"
          >
            {state.message}
          </div>
          <Button variant="outline" onClick={() => void refresh()} disabled={refreshing}>
            <RefreshCw aria-hidden />
            Try again
          </Button>
        </CardContent>
      </Card>
    );
  }

  const { profile } = state;
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-lg font-semibold">This machine</h2>
        <Badge>{TIER_LABELS[profile.tier]}</Badge>
        <Button
          variant="outline"
          size="sm"
          onClick={() => void refresh()}
          disabled={refreshing}
          className="ml-auto"
        >
          <RefreshCw aria-hidden className={refreshing ? 'animate-spin' : undefined} />
          {refreshing ? 'Refreshing…' : 'Refresh'}
        </Button>
      </div>

      {profile.warnings.length > 0 && (
        <ul className="flex flex-col gap-1.5 rounded-lg border border-accent/40 bg-accent/10 p-3">
          {profile.warnings.map((warning) => (
            <li key={warning} className="flex items-start gap-2 text-sm text-accent-foreground">
              <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
              {warning}
            </li>
          ))}
        </ul>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <CpuCard cpu={profile.cpu} />
        <MemoryCard memory={profile.memory} />
        <StorageCard disk={profile.disk} os={profile.os} />
        {profile.gpus.map((gpu) => (
          <GpuCard key={`${gpu.name}-${gpu.source}`} gpu={gpu} />
        ))}
      </div>

      {profile.gpus.length === 0 && (
        <EmptyState
          icon={Cpu}
          title="No GPU detected"
          description="MinKai can still run small models on the CPU, but image generation will be slow. Check the fit list below."
        />
      )}

      <FitList profile={profile} />
      <OverrideForm onSaved={refresh} />
    </div>
  );
}
