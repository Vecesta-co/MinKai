import { describe, expect, it } from 'vitest';
import { liveStatsSchema } from '@minkai/shared';
import { createLiveReader } from '../src/hardware/live.js';
import { fakeRunner, fixture, ok } from './hardware-helpers.js';

const readRamFreeGb = async () => 8;

describe('createLiveReader', () => {
  it('reports the max free VRAM across NVIDIA GPUs', async () => {
    const read = createLiveReader({
      run: fakeRunner({ 'nvidia-smi': ok('24126\n12000\n') }),
      readRamFreeGb,
      platform: 'linux',
    });
    const stats = await read();
    expect(liveStatsSchema.safeParse(stats).success).toBe(true);
    expect(stats.ramFreeGb).toBe(8);
    expect(stats.vramFreeGb).toBe(24126 / 1024);
  });

  it('falls back to rocm-smi on linux when nvidia-smi is missing', async () => {
    const read = createLiveReader({
      run: fakeRunner({ 'rocm-smi': ok(fixture('rocm-single.json')) }),
      readRamFreeGb,
      platform: 'linux',
    });
    const stats = await read();
    expect(stats.vramFreeGb).toBe(22);
  });

  it('does not try rocm-smi on non-linux platforms', async () => {
    const read = createLiveReader({
      run: fakeRunner({ 'rocm-smi': ok(fixture('rocm-single.json')) }),
      readRamFreeGb,
      platform: 'win32',
    });
    const stats = await read();
    expect(stats.vramFreeGb).toBeNull();
  });

  it('reports null VRAM when every probe fails or returns garbage', async () => {
    const read = createLiveReader({
      run: fakeRunner({
        'nvidia-smi': ok(fixture('nvidia-garbage.txt')),
        'rocm-smi': ok(fixture('rocm-garbage.txt')),
      }),
      readRamFreeGb,
      platform: 'linux',
    });
    const stats = await read();
    expect(stats.vramFreeGb).toBeNull();
    expect(stats.ramFreeGb).toBe(8);
  });
});
