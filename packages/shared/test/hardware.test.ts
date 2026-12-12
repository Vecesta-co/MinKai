import { describe, expect, it } from 'vitest';
import {
  fitResultSchema,
  gpuSchema,
  hardwareOverrideSchema,
  hardwareProfileSchema,
  liveStatsSchema,
  modelRequirementSchema,
  type HardwareProfile,
} from '../src/index.js';

function makeProfile(overrides: Partial<HardwareProfile> = {}): HardwareProfile {
  return {
    cpu: {
      model: 'Test CPU',
      vendor: 'TestVendor',
      physicalCores: 8,
      threads: 16,
      arch: 'x64',
    },
    memory: { totalGb: 32, freeGb: 16 },
    gpus: [
      {
        vendor: 'nvidia',
        name: 'Test GPU',
        vramTotalGb: 12,
        vramFreeGb: 10,
        driver: '550.00',
        backend: 'cuda',
        unifiedMemory: false,
        source: 'nvidia-smi',
      },
    ],
    disk: { modelsDirFreeGb: 100 },
    os: { platform: 'linux', release: '6.0.0' },
    tier: 'high',
    warnings: [],
    ...overrides,
  };
}

describe('hardwareProfileSchema', () => {
  it('accepts a complete profile', () => {
    expect(hardwareProfileSchema.safeParse(makeProfile()).success).toBe(true);
  });

  it('accepts a CPU-only profile with no GPUs', () => {
    const profile = makeProfile({ gpus: [], tier: 'cpu-only' });
    expect(hardwareProfileSchema.safeParse(profile).success).toBe(true);
  });

  it('accepts null free VRAM and driver (iGPU without readings)', () => {
    const profile = makeProfile({
      gpus: [
        {
          vendor: 'intel',
          name: 'UHD Graphics',
          vramTotalGb: 0,
          vramFreeGb: null,
          driver: null,
          backend: 'none',
          unifiedMemory: true,
          source: 'systeminformation',
        },
      ],
    });
    expect(hardwareProfileSchema.safeParse(profile).success).toBe(true);
  });

  it('rejects negative VRAM, empty names, and unknown enums', () => {
    const bad = makeProfile();
    bad.gpus[0]!.vramTotalGb = -1;
    expect(hardwareProfileSchema.safeParse(bad).success).toBe(false);
    expect(gpuSchema.safeParse({ ...bad.gpus[0], vramTotalGb: 1, name: '' }).success).toBe(false);
    expect(
      gpuSchema.safeParse({ ...bad.gpus[0], vramTotalGb: 1, vendor: 'qualcomm' }).success,
    ).toBe(false);
    expect(gpuSchema.safeParse({ ...bad.gpus[0], vramTotalGb: 1, backend: 'opencl' }).success).toBe(
      false,
    );
    expect(hardwareProfileSchema.safeParse({ ...makeProfile(), tier: 'ultra' }).success).toBe(
      false,
    );
  });

  it('rejects non-positive total RAM and core counts', () => {
    expect(
      hardwareProfileSchema.safeParse(makeProfile({ memory: { totalGb: 0, freeGb: 0 } })).success,
    ).toBe(false);
    const badCpu = makeProfile();
    badCpu.cpu.physicalCores = 0;
    expect(hardwareProfileSchema.safeParse(badCpu).success).toBe(false);
  });
});

describe('modelRequirementSchema', () => {
  it('accepts requirements and rejects negatives', () => {
    const req = { minVramGb: 8, recommendedVramGb: 12, minRamGb: 16, diskGb: 20 };
    expect(modelRequirementSchema.safeParse(req).success).toBe(true);
    expect(modelRequirementSchema.safeParse({ ...req, diskGb: -1 }).success).toBe(false);
  });
});

describe('fitResultSchema', () => {
  it('requires a verdict, reason, and suggestion', () => {
    const result = { verdict: 'runs-well', reason: 'Enough VRAM', suggestion: 'Go ahead' };
    expect(fitResultSchema.safeParse(result).success).toBe(true);
    expect(fitResultSchema.safeParse({ ...result, verdict: 'maybe' }).success).toBe(false);
    expect(fitResultSchema.safeParse({ ...result, reason: '' }).success).toBe(false);
  });
});

describe('hardwareOverrideSchema', () => {
  it('accepts an empty override and partial fields', () => {
    expect(hardwareOverrideSchema.safeParse({}).success).toBe(true);
    expect(hardwareOverrideSchema.safeParse({ tier: 'mid' }).success).toBe(true);
    expect(hardwareOverrideSchema.safeParse({ memoryTotalGb: 64, primaryVramGb: 24 }).success).toBe(
      true,
    );
  });

  it('rejects invalid tiers and non-positive RAM', () => {
    expect(hardwareOverrideSchema.safeParse({ tier: 'ultra' }).success).toBe(false);
    expect(hardwareOverrideSchema.safeParse({ memoryTotalGb: 0 }).success).toBe(false);
    expect(hardwareOverrideSchema.safeParse({ primaryVramGb: -2 }).success).toBe(false);
  });
});

describe('liveStatsSchema', () => {
  it('accepts stats with null VRAM (no GPU readings)', () => {
    const stats = { ramFreeGb: 8.5, vramFreeGb: null, at: '2026-11-12T00:00:00.000Z' };
    expect(liveStatsSchema.safeParse(stats).success).toBe(true);
    expect(liveStatsSchema.safeParse({ ...stats, vramFreeGb: 4 }).success).toBe(true);
    expect(liveStatsSchema.safeParse({ ...stats, at: 'not-a-date' }).success).toBe(false);
  });
});
