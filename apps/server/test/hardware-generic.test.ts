import { describe, expect, it } from 'vitest';
import {
  controllerToGpu,
  readBaseSpecs,
  readDiskFreeGb,
  type SiApi,
} from '../src/hardware/generic.js';
import { fakeSi } from './hardware-helpers.js';

describe('readBaseSpecs', () => {
  it('maps the Intel iGPU-only fixture', async () => {
    const result = await readBaseSpecs(fakeSi('si-intel-igpu.json'));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.specs.cpu).toEqual({
      model: 'Core i7-12700',
      vendor: 'Intel',
      physicalCores: 12,
      threads: 20,
      arch: 'x64',
    });
    expect(result.specs.memory).toEqual({ totalGb: 16, freeGb: 8 });
    expect(result.specs.os).toEqual({ platform: 'win32', release: '10.0.26300' });
    expect(result.specs.gpus).toEqual([
      {
        vendor: 'intel',
        name: 'AlderLake-S GT1 [UHD Graphics 770]',
        vramTotalGb: 1,
        vramFreeGb: null,
        driver: null,
        backend: 'directml',
        unifiedMemory: true,
        source: 'systeminformation',
      },
    ]);
  });

  it('maps the CPU-only fixture to an empty GPU list', async () => {
    const result = await readBaseSpecs(fakeSi('si-cpu-only.json'));
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.specs.gpus).toEqual([]);
  });

  it('maps iGPU + dGPU controllers with vendor-specific backends', async () => {
    const result = await readBaseSpecs(fakeSi('si-multi-gpu.json'));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.specs.gpus.map((gpu) => [gpu.vendor, gpu.backend])).toEqual([
      ['nvidia', 'cuda'],
      ['amd', 'rocm'],
    ]);
  });

  it('returns a structured failure when systeminformation throws', async () => {
    const broken: SiApi = {
      cpu: () => Promise.reject(new Error('si exploded')),
      mem: () => Promise.resolve({ total: 1, free: 1 }),
      graphics: () => Promise.resolve({ controllers: [] }),
      osInfo: () => Promise.resolve({ platform: 'linux', release: '6.0', arch: 'x64' }),
      fsSize: () => Promise.resolve([]),
    };
    expect(await readBaseSpecs(broken)).toEqual({ ok: false, reason: 'si exploded' });
  });

  it('returns a structured failure for zero total memory', async () => {
    const si = fakeSi('si-cpu-only.json');
    si.mem = async () => ({ total: 0, free: 0 });
    const result = await readBaseSpecs(si);
    expect(result.ok).toBe(false);
  });
});

describe('controllerToGpu', () => {
  it('treats null VRAM as 0 and dynamic VRAM as unified', () => {
    const gpu = controllerToGpu(
      { vendor: 'Unknown', model: 'Virtual Adapter', vram: null, vramDynamic: true },
      'linux',
    );
    expect(gpu.vramTotalGb).toBe(0);
    expect(gpu.unifiedMemory).toBe(true);
    expect(gpu.vendor).toBe('other');
    expect(gpu.backend).toBe('none');
  });
});

describe('readDiskFreeGb', () => {
  it('picks the longest matching mount on linux', async () => {
    const si = fakeSi('si-multi-gpu.json');
    expect(await readDiskFreeGb(si, '/mnt/models/flux', 'linux')).toBe(400);
    expect(await readDiskFreeGb(si, '/data/models', 'linux')).toBe(50);
  });

  it('matches Windows drive mounts case-insensitively', async () => {
    const si = fakeSi('si-intel-igpu.json');
    expect(await readDiskFreeGb(si, 'C:\\Users\\me\\MinKai\\data\\models', 'win32')).toBe(200);
  });

  it('returns null when no mount matches or fsSize fails', async () => {
    const si = fakeSi('si-cpu-only.json');
    si.fsSize = async () => [{ mount: '/mnt/models', available: 1000 }];
    expect(await readDiskFreeGb(si, '/data/models', 'linux')).toBeNull();
    si.fsSize = () => Promise.reject(new Error('nope'));
    expect(await readDiskFreeGb(si, '/data/models', 'linux')).toBeNull();
  });
});
