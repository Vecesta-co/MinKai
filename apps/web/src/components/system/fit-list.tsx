import type { FitVerdict, HardwareProfile } from '@minkai/shared';
import { CATALOG, evaluateFit } from '@minkai/catalog';
import { Badge, Card, CardContent, CardDescription, CardHeader, CardTitle } from '@minkai/ui';
import { VERDICT_LABELS } from '@/lib/hardware';

const VERDICT_VARIANT: Record<FitVerdict, 'default' | 'secondary' | 'destructive' | 'outline'> = {
  'runs-well': 'default',
  'runs-slow': 'secondary',
  'wont-fit': 'destructive',
  unknown: 'outline',
};

export function FitList({ profile }: { profile: HardwareProfile }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>What this machine can run</CardTitle>
        <CardDescription>
          Estimated requirements for local inference. Actual results vary with quantization and
          settings.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <ul className="flex flex-col gap-3">
          {CATALOG.flatMap((model) => {
            if (!model.requirement) return [];
            const fit = evaluateFit(model.requirement, profile);
            return [
              <li key={model.id} className="rounded-lg border p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-medium">{model.name}</span>
                  <Badge variant={VERDICT_VARIANT[fit.verdict]}>
                    {VERDICT_LABELS[fit.verdict]}
                  </Badge>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">{fit.reason}</p>
                <p className="mt-0.5 text-xs">{fit.suggestion}</p>
              </li>,
            ];
          })}
        </ul>
      </CardContent>
    </Card>
  );
}
