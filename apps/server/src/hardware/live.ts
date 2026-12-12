import { liveStatsSchema, type LiveStats } from '@minkai/shared';
import { parseRocmJson } from './amd.js';
import { MIB_PER_GB, asFiniteNumber } from './probe.js';
import type { CommandRunner } from './runner.js';

export const LIVE_INTERVAL_MS = 2000;

export interface LiveReaderOptions {
  run: CommandRunner;
  readRamFreeGb: () => Promise<number>;
  platform: string;
}

async function nvidiaFreeVramGb(run: CommandRunner): Promise<number | null> {
  const result = await run('nvidia-smi', [
    '--query-gpu=memory.free',
    '--format=csv,noheader,nounits',
  ]);
  if (!result.ok) return null;
  let max: number | null = null;
  for (const line of result.stdout.split('\n')) {
    const mib = asFiniteNumber(line.trim());
    if (mib !== null && mib >= 0) max = Math.max(max ?? 0, mib / MIB_PER_GB);
  }
  return max;
}

async function rocmFreeVramGb(run: CommandRunner): Promise<number | null> {
  const result = await run('rocm-smi', ['--showproductname', '--showmeminfo', 'vram', '--json']);
  if (!result.ok) return null;
  const gpus = parseRocmJson(result.stdout);
  let max: number | null = null;
  for (const gpu of gpus) {
    if (gpu.vramFreeGb !== null) max = Math.max(max ?? 0, gpu.vramFreeGb);
  }
  return max;
}

export function createLiveReader(options: LiveReaderOptions): () => Promise<LiveStats> {
  return async () => {
    const ramFreeGb = await options.readRamFreeGb();
    let vramFreeGb = await nvidiaFreeVramGb(options.run);
    if (vramFreeGb === null && options.platform === 'linux') {
      vramFreeGb = await rocmFreeVramGb(options.run);
    }
    return liveStatsSchema.parse({
      ramFreeGb,
      vramFreeGb,
      at: new Date().toISOString(),
    });
  };
}
