import { evaluateFit } from '@minkai/catalog';
import type { FitVerdict, HardwareProfile, ModelInfo } from '@minkai/shared';
import { Badge, type BadgeProps } from '@minkai/ui';
import { VERDICT_LABELS } from '@/lib/hardware';

const VERDICT_VARIANT: Record<FitVerdict, NonNullable<BadgeProps['variant']>> = {
  'runs-well': 'default',
  'runs-slow': 'accent',
  'wont-fit': 'destructive',
  unknown: 'secondary',
};

// Hardware-fit verdict for local models (Phase 3 engine). Hosted models have no
// requirement, so they render nothing here.
export function FitBadge({
  model,
  profile,
}: {
  model: ModelInfo;
  profile: HardwareProfile | null;
}) {
  if (!model.requirement) return null;
  if (!profile) {
    return (
      <Badge
        variant="secondary"
        title="Run a hardware scan to see how this model fits this machine."
      >
        Fit unknown
      </Badge>
    );
  }
  const fit = evaluateFit(model.requirement, profile);
  return (
    <Badge variant={VERDICT_VARIANT[fit.verdict]} title={`${fit.reason} ${fit.suggestion}`}>
      {VERDICT_LABELS[fit.verdict]}
    </Badge>
  );
}
