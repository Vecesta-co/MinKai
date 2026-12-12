import { Cpu } from 'lucide-react';
import { formatGb, TIER_LABELS } from '@/lib/hardware';
import { useHardwareProfile } from '@/lib/use-hardware-profile';
import { useLiveStats } from '@/lib/use-live-stats';

export function HardwareChip() {
  const { state } = useHardwareProfile();
  const stats = useLiveStats();
  if (state.kind !== 'ready') return null;
  const tier = TIER_LABELS[state.profile.tier];
  const free =
    stats?.vramFreeGb != null
      ? `${formatGb(stats.vramFreeGb)} VRAM free`
      : stats !== null
        ? `${formatGb(stats.ramFreeGb)} RAM free`
        : null;
  return (
    <div className="hidden items-center gap-1.5 rounded-full border bg-secondary px-3 py-1 text-xs text-secondary-foreground md:inline-flex">
      <Cpu aria-hidden className="size-3.5" />
      <span className="font-medium">{tier}</span>
      {free !== null && <span className="text-muted-foreground">· {free}</span>}
    </div>
  );
}
