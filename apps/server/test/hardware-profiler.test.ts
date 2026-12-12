import { describe, expect, it } from 'vitest';
import { hardwareProfileSchema } from '@minkai/shared';
import { createAppleProbe } from '../src/hardware/apple.js';
import { readBaseSpecs } from '../src/hardware/generic.js';
import { createNvidiaProbe } from '../src/hardware/nvidia.js';
import { nodeFallbackSpecs } from '../src/hardware/node-base.js';
import { HardwareProfiler, type ProfilerOptions } from '../src/hardware/profiler.js';
import { fakeRunner, fakeSi, fixture, ok } from './hardware-helpers.js';

function makeProfiler(overrides: Partial<ProfilerOptions> = {}): {
  profiler: HardwareProfiler;
  calls: { base: number };
} {
  const calls = { base: 0 };
  const options: ProfilerOptions = {
    probes: [createNvidiaProbe(fakeRunner({ 'nvidia-smi': ok(fixture('nvidia-single.txt')) }))],
    readBase: async () => {
      calls.base += 1;
      return readBaseSpecs(fakeSi('si-multi-gpu.json'));
    },
    readDiskFreeGb: async () => 400,
    loadOverride: async () => null,
    fallbackSpecs: nodeFallbackSpecs,
    ...overrides,
  };
  return { profiler: new HardwareProfiler(options), calls };
}

describe('HardwareProfiler', () => {
  it('merges vendor readings over generic ones and computes the tier', async () => {
    const { profiler } = makeProfiler();
    const profile = await profiler.getProfile();
    expect(hardwareProfileSchema.safeParse(profile).success).toBe(true);
    // 24 GB VRAM + 32 GB RAM → high (workstation needs 64 GB RAM).
    expect(profile.tier).toBe('high');
    expect(profile.gpus.map((gpu) => [gpu.name, gpu.source])).toEqual([
      ['NVIDIA GeForce RTX 4090', 'nvidia-smi'],
      ['Raphael', 'systeminformation'],
    ]);
    expect(profile.disk.modelsDirFreeGb).toBe(400);
    expect(profile.warnings).toEqual([]);
  });

  it('caches for 30 s and refresh() bypasses the cache', async () => {
    let now = 0;
    const { profiler, calls } = makeProfiler({ now: () => now });
    await profiler.getProfile();
    now = 29_999;
    await profiler.getProfile();
    expect(calls.base).toBe(1);
    now = 30_000;
    await profiler.getProfile();
    expect(calls.base).toBe(2);
    await profiler.refresh();
    expect(calls.base).toBe(3);
  });

  it('applies a manual override to tier, RAM, and primary VRAM', async () => {
    const { profiler } = makeProfiler({
      loadOverride: async () => ({ tier: 'workstation', memoryTotalGb: 64, primaryVramGb: 48 }),
    });
    const profile = await profiler.getProfile();
    expect(profile.tier).toBe('workstation');
    expect(profile.memory.totalGb).toBe(64);
    expect(profile.gpus[0]?.vramTotalGb).toBe(48);
    expect(profile.gpus[0]?.source).toBe('override');
    expect(profile.warnings).toContain('Manual hardware override is active.');
  });

  it('treats an empty override (PUT {}) as cleared, not active', async () => {
    const { profiler } = makeProfiler({ loadOverride: async () => ({}) });
    const profile = await profiler.getProfile();
    expect(profile.warnings).toEqual([]);
    expect(profile.tier).toBe('high');
    expect(profile.memory.totalGb).toBe(32);
  });

  it('creates a manual GPU when overriding VRAM on a CPU-only machine', async () => {
    const { profiler } = makeProfiler({
      probes: [],
      readBase: async () => readBaseSpecs(fakeSi('si-cpu-only.json')),
      loadOverride: async () => ({ primaryVramGb: 12 }),
    });
    const profile = await profiler.getProfile();
    expect(profile.gpus).toHaveLength(1);
    expect(profile.gpus[0]?.name).toBe('Manually configured GPU');
    expect(profile.tier).toBe('entry');
  });

  it('falls back to node:os specs with a warning when the base probe fails', async () => {
    const { profiler } = makeProfiler({
      probes: [],
      readBase: async () => ({ ok: false, reason: 'si exploded' }),
    });
    const profile = await profiler.getProfile();
    expect(hardwareProfileSchema.safeParse(profile).success).toBe(true);
    expect(profile.tier).toBe('cpu-only');
    expect(profile.warnings).toContain('Hardware detection degraded: si exploded');
  });

  it('warns on probe timeout but keeps generic readings', async () => {
    const { profiler } = makeProfiler({
      probes: [
        createNvidiaProbe(
          fakeRunner({ 'nvidia-smi': { ok: false, reason: 'timed out after 3000 ms' } }),
        ),
      ],
    });
    const profile = await profiler.getProfile();
    expect(profile.warnings).toContain('nvidia-smi probe failed: timed out after 3000 ms');
    expect(profile.gpus[0]?.source).toBe('systeminformation');
  });

  it('stays silent when a vendor tool is simply not installed (ENOENT)', async () => {
    const { profiler } = makeProfiler({ probes: [createNvidiaProbe(fakeRunner({}))] });
    const profile = await profiler.getProfile();
    expect(profile.warnings).toEqual([]);
  });

  it('never crashes on garbage probe output', async () => {
    const { profiler } = makeProfiler({
      probes: [createNvidiaProbe(fakeRunner({ 'nvidia-smi': ok(fixture('nvidia-garbage.txt')) }))],
    });
    const profile = await profiler.getProfile();
    expect(hardwareProfileSchema.safeParse(profile).success).toBe(true);
    expect(profile.warnings).toContain(
      'nvidia-smi probe failed: no valid GPU rows in nvidia-smi output',
    );
  });

  it('warns that Apple Silicon VRAM is a unified-memory estimate', async () => {
    const { profiler } = makeProfiler({
      probes: [
        createAppleProbe(
          fakeRunner({
            sysctl: ok(fixture('apple-m2-memsize.txt')),
            system_profiler: ok(fixture('apple-m2-display.json')),
          }),
        ),
      ],
      readBase: async () => readBaseSpecs(fakeSi('si-cpu-only.json')),
    });
    const profile = await profiler.getProfile();
    expect(profile.gpus[0]?.unifiedMemory).toBe(true);
    expect(profile.warnings).toContain(
      'Apple Silicon shares system memory with the GPU; VRAM is an estimate.',
    );
  });

  it('warns and keeps detected values when the override store fails', async () => {
    const { profiler } = makeProfiler({
      loadOverride: () => Promise.reject(new Error('db locked')),
    });
    const profile = await profiler.getProfile();
    expect(profile.warnings).toContain(
      'Could not load the hardware override; using detected values.',
    );
    expect(profile.tier).toBe('high');
  });

  it('reports zero disk with a warning when free space is unknown', async () => {
    const { profiler } = makeProfiler({ readDiskFreeGb: async () => null });
    const profile = await profiler.getProfile();
    expect(profile.disk.modelsDirFreeGb).toBe(0);
    expect(profile.warnings).toContain('Could not determine free disk space for models.');
  });
});
