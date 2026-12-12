import {
  hardwareProfileSchema,
  type HardwareOverride,
  type HardwareProfile,
  type Tier,
} from '@minkai/shared';
import type { BaseResult, BaseSpecs } from './generic.js';
import { mergeGpus, type VendorGpus } from './merge.js';
import type { GpuReading, Probe, ProbeResult } from './probe.js';
import { computeTier } from './tiers.js';

export const PROFILE_CACHE_MS = 30_000;

export interface ProfilerOptions {
  probes: Probe[];
  readBase: () => Promise<BaseResult>;
  readDiskFreeGb: () => Promise<number | null>;
  loadOverride: () => Promise<HardwareOverride | null>;
  fallbackSpecs: () => BaseSpecs;
  now?: () => number;
  cacheMs?: number;
}

async function safeRun(probe: Probe): Promise<ProbeResult> {
  try {
    return await probe.run();
  } catch (error) {
    return { ok: false, reason: error instanceof Error ? error.message : 'probe threw' };
  }
}

export class HardwareProfiler {
  private cached: { profile: HardwareProfile; at: number } | null = null;

  constructor(private readonly options: ProfilerOptions) {}

  async getProfile(): Promise<HardwareProfile> {
    const now = this.options.now?.() ?? Date.now();
    const cacheMs = this.options.cacheMs ?? PROFILE_CACHE_MS;
    if (this.cached !== null && now - this.cached.at < cacheMs) return this.cached.profile;
    return this.refresh();
  }

  async refresh(): Promise<HardwareProfile> {
    const profile = await this.detect();
    this.cached = { profile, at: this.options.now?.() ?? Date.now() };
    return profile;
  }

  private async detect(): Promise<HardwareProfile> {
    const warnings: string[] = [];
    const baseResult = await this.options.readBase();
    let base: BaseSpecs;
    if (baseResult.ok) {
      base = baseResult.specs;
    } else {
      base = this.options.fallbackSpecs();
      warnings.push(`Hardware detection degraded: ${baseResult.reason}`);
    }

    const results = await Promise.all(this.options.probes.map(safeRun));
    const vendorGpus: VendorGpus[] = [];
    results.forEach((result, index) => {
      const probe = this.options.probes[index];
      if (!probe) return;
      if (!result.ok) {
        // A missing vendor tool (ENOENT) is normal, not a warning.
        if (!/ENOENT/i.test(result.reason)) {
          warnings.push(`${probe.id} probe failed: ${result.reason}`);
        }
        return;
      }
      const first = result.gpus[0];
      if (first) vendorGpus.push({ vendor: first.vendor, gpus: result.gpus });
    });

    let gpus = mergeGpus(base.gpus, vendorGpus);
    if (gpus.some((gpu) => gpu.unifiedMemory && gpu.source === 'system_profiler')) {
      warnings.push('Apple Silicon shares system memory with the GPU; VRAM is an estimate.');
    }

    const diskFreeGb = await this.options.readDiskFreeGb();
    if (diskFreeGb === null) warnings.push('Could not determine free disk space for models.');

    let memory = base.memory;
    let override: HardwareOverride | null = null;
    try {
      override = await this.options.loadOverride();
    } catch {
      warnings.push('Could not load the hardware override; using detected values.');
    }
    // PUT {} clears the override; an empty object must not count as active.
    if (override && Object.values(override).some((value) => value !== undefined)) {
      if (override.memoryTotalGb !== undefined) {
        memory = {
          totalGb: override.memoryTotalGb,
          freeGb: Math.min(memory.freeGb, override.memoryTotalGb),
        };
      }
      if (override.primaryVramGb !== undefined) {
        gpus = applyPrimaryVramOverride(gpus, override.primaryVramGb);
      }
      warnings.push('Manual hardware override is active.');
    }

    const bestVramGb = gpus.reduce((max, gpu) => Math.max(max, gpu.vramTotalGb), 0);
    const tier: Tier = override?.tier ?? computeTier(bestVramGb, memory.totalGb);

    return hardwareProfileSchema.parse({
      cpu: base.cpu,
      memory,
      gpus,
      disk: { modelsDirFreeGb: diskFreeGb ?? 0 },
      os: base.os,
      tier,
      warnings,
    });
  }
}

function applyPrimaryVramOverride(gpus: GpuReading[], vramGb: number): GpuReading[] {
  const primary = gpus[0];
  if (!primary) {
    return [
      {
        vendor: 'other',
        name: 'Manually configured GPU',
        vramTotalGb: vramGb,
        vramFreeGb: null,
        driver: null,
        backend: 'none',
        unifiedMemory: false,
        source: 'override',
      },
    ];
  }
  const updated: GpuReading = {
    ...primary,
    vramTotalGb: vramGb,
    vramFreeGb: null,
    source: 'override',
  };
  return [updated, ...gpus.slice(1)].sort((a, b) => b.vramTotalGb - a.vramTotalGb);
}
