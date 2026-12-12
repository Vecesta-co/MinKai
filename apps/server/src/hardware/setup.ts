import os from 'node:os';
import path from 'node:path';
import si from 'systeminformation';
import { hardwareOverrideSchema, type HardwareOverride, type LiveStats } from '@minkai/shared';
import type { Db } from '../db/index.js';
import { readSetting } from '../db/settings.js';
import { createAmdProbe } from './amd.js';
import { createAppleProbe } from './apple.js';
import { readBaseSpecs, readDiskFreeGb } from './generic.js';
import { createLiveReader } from './live.js';
import { createNvidiaProbe } from './nvidia.js';
import { nodeFallbackSpecs } from './node-base.js';
import { bytesToGb, type Probe } from './probe.js';
import { HardwareProfiler } from './profiler.js';
import { createCommandRunner } from './runner.js';

export const HARDWARE_OVERRIDE_KEY = 'hardware.override';

export interface HardwareSystem {
  profiler: HardwareProfiler;
  readLive: () => Promise<LiveStats>;
}

export function createOverrideLoader(db: Db): () => Promise<HardwareOverride | null> {
  return async () => {
    const raw = await readSetting(db, HARDWARE_OVERRIDE_KEY);
    if (raw === null) return null;
    try {
      const parsed = hardwareOverrideSchema.safeParse(JSON.parse(raw));
      return parsed.success ? parsed.data : null;
    } catch {
      return null;
    }
  };
}

export function createHardwareSystem(dataDir: string, db: Db): HardwareSystem {
  const run = createCommandRunner();
  const platform = process.platform;
  // Vendor tools are platform-specific; a missing tool fails with ENOENT,
  // which the profiler treats as "not installed" rather than a warning.
  const probes: Probe[] = [createNvidiaProbe(run)];
  if (platform === 'linux') probes.push(createAmdProbe(run));
  if (platform === 'darwin') probes.push(createAppleProbe(run));

  const modelsDir = path.join(dataDir, 'models');
  const profiler = new HardwareProfiler({
    probes,
    readBase: () => readBaseSpecs(si),
    readDiskFreeGb: () => readDiskFreeGb(si, modelsDir, platform),
    loadOverride: createOverrideLoader(db),
    fallbackSpecs: nodeFallbackSpecs,
  });

  const readLive = createLiveReader({
    run,
    readRamFreeGb: async () => {
      try {
        const mem = await si.mem();
        return bytesToGb(mem.free);
      } catch {
        return bytesToGb(os.freemem());
      }
    },
    platform,
  });

  return { profiler, readLive };
}
