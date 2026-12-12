import { describe, expect, it } from 'vitest';
import { mergeGpus } from '../src/hardware/merge.js';
import type { GpuReading } from '../src/hardware/probe.js';

function gpu(overrides: Partial<GpuReading>): GpuReading {
  return {
    vendor: 'nvidia',
    name: 'GPU',
    vramTotalGb: 8,
    vramFreeGb: null,
    driver: null,
    backend: 'cuda',
    unifiedMemory: false,
    source: 'systeminformation',
    ...overrides,
  };
}

describe('mergeGpus', () => {
  it('lets the vendor tool replace generic readings for its vendor', () => {
    const generic = [gpu({ name: 'RTX 3060 (generic)', vramTotalGb: 12 })];
    const vendor = [
      gpu({
        name: 'NVIDIA GeForce RTX 3060',
        vramTotalGb: 12,
        vramFreeGb: 11,
        source: 'nvidia-smi',
      }),
    ];
    const merged = mergeGpus(generic, [{ vendor: 'nvidia', gpus: vendor }]);
    expect(merged).toHaveLength(1);
    expect(merged[0]?.source).toBe('nvidia-smi');
    expect(merged[0]?.vramFreeGb).toBe(11);
  });

  it('keeps an iGPU of a different vendor alongside the dGPU', () => {
    const generic = [
      gpu({ name: 'RTX 3060', vramTotalGb: 12 }),
      gpu({ vendor: 'intel', name: 'UHD 770', vramTotalGb: 1, backend: 'directml' }),
    ];
    const vendor = [
      gpu({ name: 'NVIDIA GeForce RTX 3060', vramTotalGb: 12, source: 'nvidia-smi' }),
    ];
    const merged = mergeGpus(generic, [{ vendor: 'nvidia', gpus: vendor }]);
    expect(merged.map((g) => g.vendor)).toEqual(['nvidia', 'intel']);
  });

  it('preserves multi-GPU lists from the vendor tool', () => {
    const vendor = [
      gpu({ name: 'RTX 4090', vramTotalGb: 24, source: 'nvidia-smi' }),
      gpu({ name: 'RTX 4090', vramTotalGb: 24, source: 'nvidia-smi' }),
    ];
    const merged = mergeGpus([], [{ vendor: 'nvidia', gpus: vendor }]);
    expect(merged).toHaveLength(2);
  });

  it('sorts by VRAM descending so the primary GPU is first', () => {
    const generic = [
      gpu({ vendor: 'intel', name: 'iGPU', vramTotalGb: 1 }),
      gpu({ vendor: 'amd', name: 'dGPU', vramTotalGb: 16, backend: 'rocm' }),
    ];
    const merged = mergeGpus(generic, []);
    expect(merged.map((g) => g.vramTotalGb)).toEqual([16, 1]);
  });

  it('keeps generic readings when no vendor probe succeeded', () => {
    const generic = [gpu({})];
    expect(mergeGpus(generic, [])).toEqual(generic);
  });
});
