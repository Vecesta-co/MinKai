import { describe, expect, it } from 'vitest';
import {
  fitResultSchema,
  type Gpu,
  type HardwareProfile,
  type ModelRequirement,
} from '@minkai/shared';
import { bestGpu, evaluateFit } from '../src/index.js';

const REQUIREMENT: ModelRequirement = {
  minVramGb: 8,
  recommendedVramGb: 12,
  minRamGb: 16,
  diskGb: 20,
};

function gpu(vramTotalGb: number, overrides: Partial<Gpu> = {}): Gpu {
  return {
    vendor: 'nvidia',
    name: 'Test GPU',
    vramTotalGb,
    vramFreeGb: null,
    driver: null,
    backend: 'cuda',
    unifiedMemory: false,
    source: 'nvidia-smi',
    ...overrides,
  };
}

function profile(gpus: Gpu[], ramGb = 32, diskGb = 100): HardwareProfile {
  return {
    cpu: { model: 'CPU', vendor: 'V', physicalCores: 8, threads: 16, arch: 'x64' },
    memory: { totalGb: ramGb, freeGb: ramGb / 2 },
    gpus,
    disk: { modelsDirFreeGb: diskGb },
    os: { platform: 'linux', release: '6.0' },
    tier: 'high',
    warnings: [],
  };
}

describe('evaluateFit VRAM boundaries', () => {
  const cases: [vram: number, expected: string][] = [
    [24, 'runs-well'],
    [12, 'runs-well'],
    [11.99, 'runs-slow'],
    [8, 'runs-slow'],
    [7.99, 'wont-fit'],
    [0.5, 'wont-fit'],
  ];
  it.each(cases)('VRAM %s GB → %s', (vram, expected) => {
    expect(evaluateFit(REQUIREMENT, profile([gpu(vram)])).verdict).toBe(expected);
  });
});

describe('evaluateFit RAM and disk boundaries', () => {
  it('passes at exactly the RAM minimum and fails just below', () => {
    expect(evaluateFit(REQUIREMENT, profile([gpu(24)], 16)).verdict).toBe('runs-well');
    const result = evaluateFit(REQUIREMENT, profile([gpu(24)], 15.99));
    expect(result.verdict).toBe('wont-fit');
    expect(result.reason).toContain('RAM');
  });

  it('passes at exactly the disk minimum and fails just below', () => {
    expect(evaluateFit(REQUIREMENT, profile([gpu(24)], 32, 20)).verdict).toBe('runs-well');
    const result = evaluateFit(REQUIREMENT, profile([gpu(24)], 32, 19.99));
    expect(result.verdict).toBe('wont-fit');
    expect(result.reason).toContain('disk');
  });

  it('checks RAM before VRAM when both fail', () => {
    const result = evaluateFit(REQUIREMENT, profile([gpu(1)], 8));
    expect(result.verdict).toBe('wont-fit');
    expect(result.reason).toContain('RAM');
  });
});

describe('evaluateFit GPU presence', () => {
  it('CPU-only machine: wont-fit for GPU models, runs-slow for CPU-capable ones', () => {
    const cpuOnly = profile([]);
    expect(evaluateFit(REQUIREMENT, cpuOnly).verdict).toBe('wont-fit');
    const cpuModel = { ...REQUIREMENT, minVramGb: 0, recommendedVramGb: 0 };
    expect(evaluateFit(cpuModel, cpuOnly).verdict).toBe('runs-slow');
  });

  it('detected GPU with unreadable VRAM → unknown', () => {
    const igpu = profile([
      gpu(0, { vendor: 'intel', unifiedMemory: true, source: 'systeminformation' }),
    ]);
    const result = evaluateFit(REQUIREMENT, igpu);
    expect(result.verdict).toBe('unknown');
    expect(result.suggestion).toContain('override');
  });

  it('uses the best GPU in a multi-GPU system', () => {
    expect(evaluateFit(REQUIREMENT, profile([gpu(4), gpu(24)])).verdict).toBe('runs-well');
    expect(bestGpu(profile([gpu(4), gpu(24)]))?.vramTotalGb).toBe(24);
  });

  it('counts unified memory toward VRAM and says so', () => {
    const mac = profile([
      gpu(16, {
        vendor: 'apple',
        backend: 'metal',
        unifiedMemory: true,
        source: 'system_profiler',
      }),
    ]);
    const result = evaluateFit(REQUIREMENT, mac);
    expect(result.verdict).toBe('runs-well');
    expect(result.reason).toContain('unified');
  });
});

describe('evaluateFit output contract', () => {
  it('always returns a schema-valid result with reason and suggestion', () => {
    const profiles = [
      profile([gpu(24)]),
      profile([gpu(8)]),
      profile([gpu(1)]),
      profile([]),
      profile([gpu(0)]),
      profile([gpu(24)], 8),
      profile([gpu(24)], 32, 1),
    ];
    for (const p of profiles) {
      const result = evaluateFit(REQUIREMENT, p);
      expect(fitResultSchema.safeParse(result).success).toBe(true);
      expect(result.reason.length).toBeGreaterThan(0);
      expect(result.suggestion.length).toBeGreaterThan(0);
    }
  });
});
