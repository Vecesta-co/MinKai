import {
  MIB_PER_GB,
  asFiniteNumber,
  type GpuReading,
  type Probe,
  type ProbeResult,
} from './probe.js';
import type { CommandRunner } from './runner.js';

// Verified against the NVIDIA nvidia-smi man page: memory.total/memory.free
// are MiB with nounits; driver_version may be "[N/A]" on some platforms.
const QUERY_ARGS = [
  '--query-gpu=name,memory.total,memory.free,driver_version',
  '--format=csv,noheader,nounits',
];

export function parseNvidiaCsv(stdout: string): GpuReading[] {
  const gpus: GpuReading[] = [];
  for (const line of stdout.split('\n')) {
    const trimmed = line.trim();
    if (trimmed === '') continue;
    const fields = trimmed.split(',').map((field) => field.trim());
    if (fields.length < 4) continue;
    const [name, totalRaw, freeRaw, driverRaw] = fields;
    const totalMib = asFiniteNumber(totalRaw);
    if (!name || totalMib === null || totalMib < 0) continue;
    const freeMib = asFiniteNumber(freeRaw);
    const driver = driverRaw && driverRaw !== '[N/A]' ? driverRaw : null;
    gpus.push({
      vendor: 'nvidia',
      name,
      vramTotalGb: totalMib / MIB_PER_GB,
      vramFreeGb: freeMib !== null && freeMib >= 0 ? freeMib / MIB_PER_GB : null,
      driver,
      backend: 'cuda',
      unifiedMemory: false,
      source: 'nvidia-smi',
    });
  }
  return gpus;
}

export function createNvidiaProbe(run: CommandRunner): Probe {
  return {
    id: 'nvidia-smi',
    async run(): Promise<ProbeResult> {
      const result = await run('nvidia-smi', QUERY_ARGS);
      if (!result.ok) return { ok: false, reason: result.reason };
      const gpus = parseNvidiaCsv(result.stdout);
      if (gpus.length === 0) return { ok: false, reason: 'no valid GPU rows in nvidia-smi output' };
      return { ok: true, gpus };
    },
  };
}
