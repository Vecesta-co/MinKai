import type { Cpu, Gpu, HardwareProfile } from '@minkai/shared';
import { Badge, Card, CardContent, CardHeader, CardTitle } from '@minkai/ui';
import { formatGb } from '@/lib/hardware';

function UsageBar({ label, usedGb, totalGb }: { label: string; usedGb: number; totalGb: number }) {
  const pct = totalGb > 0 ? Math.min(100, Math.round((usedGb / totalGb) * 100)) : 0;
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>{label}</span>
        <span>
          {formatGb(usedGb)} / {formatGb(totalGb)}
        </span>
      </div>
      <div
        role="progressbar"
        aria-label={label}
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
        className="h-2 overflow-hidden rounded-full bg-muted"
      >
        <div className="h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 text-sm">
      <dt className="shrink-0 text-muted-foreground">{label}</dt>
      <dd className="text-right font-medium">{value}</dd>
    </div>
  );
}

export function CpuCard({ cpu }: { cpu: Cpu }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Processor</CardTitle>
      </CardHeader>
      <CardContent>
        <dl className="flex flex-col gap-2">
          <Row label="Model" value={cpu.model} />
          <Row label="Vendor" value={cpu.vendor} />
          <Row label="Cores / threads" value={`${cpu.physicalCores} / ${cpu.threads}`} />
          <Row label="Architecture" value={cpu.arch} />
        </dl>
      </CardContent>
    </Card>
  );
}

export function MemoryCard({ memory }: { memory: HardwareProfile['memory'] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Memory</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <UsageBar
          label="RAM used"
          usedGb={memory.totalGb - memory.freeGb}
          totalGb={memory.totalGb}
        />
        <p className="text-xs text-muted-foreground">{formatGb(memory.freeGb)} free right now</p>
      </CardContent>
    </Card>
  );
}

export function GpuCard({ gpu }: { gpu: Gpu }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-2">
          {gpu.name}
          <Badge variant="secondary">{gpu.backend}</Badge>
          {gpu.unifiedMemory && <Badge variant="outline">unified memory</Badge>}
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {gpu.vramFreeGb !== null ? (
          <UsageBar
            label="VRAM used"
            usedGb={gpu.vramTotalGb - gpu.vramFreeGb}
            totalGb={gpu.vramTotalGb}
          />
        ) : (
          <p className="text-sm">
            {formatGb(gpu.vramTotalGb)} VRAM
            {gpu.unifiedMemory
              ? ' (estimated, shared with system RAM)'
              : ' — free VRAM not reported'}
          </p>
        )}
        <dl className="flex flex-col gap-2">
          <Row label="Vendor" value={gpu.vendor} />
          {gpu.driver !== null && <Row label="Driver" value={gpu.driver} />}
          <Row label="Detected via" value={gpu.source} />
        </dl>
      </CardContent>
    </Card>
  );
}

export function StorageCard({ disk, os }: Pick<HardwareProfile, 'disk' | 'os'>) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Storage & OS</CardTitle>
      </CardHeader>
      <CardContent>
        <dl className="flex flex-col gap-2">
          <Row label="Models dir free" value={formatGb(disk.modelsDirFreeGb)} />
          <Row label="Platform" value={os.platform} />
          <Row label="Release" value={os.release} />
        </dl>
      </CardContent>
    </Card>
  );
}
