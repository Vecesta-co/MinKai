import { describe, expect, it } from 'vitest';
import { createNvidiaProbe, parseNvidiaCsv } from '../src/hardware/nvidia.js';
import { fakeRunner, fixture, ok } from './hardware-helpers.js';

describe('parseNvidiaCsv', () => {
  it('parses the single-GPU golden fixture', () => {
    const gpus = parseNvidiaCsv(fixture('nvidia-single.txt'));
    expect(gpus).toEqual([
      {
        vendor: 'nvidia',
        name: 'NVIDIA GeForce RTX 4090',
        vramTotalGb: 24,
        vramFreeGb: 24126 / 1024,
        driver: '550.54.14',
        backend: 'cuda',
        unifiedMemory: false,
        source: 'nvidia-smi',
      },
    ]);
  });

  it('parses the multi-GPU golden fixture keeping both cards', () => {
    const gpus = parseNvidiaCsv(fixture('nvidia-multi.txt'));
    expect(gpus).toHaveLength(2);
    expect(gpus[1]?.name).toBe('NVIDIA GeForce RTX 3060');
    expect(gpus[1]?.vramTotalGb).toBe(12);
  });

  it('skips garbage lines but keeps valid rows', () => {
    const gpus = parseNvidiaCsv(`garbage line\n${fixture('nvidia-single.txt')}\n,,,\n`);
    expect(gpus).toHaveLength(1);
  });

  it('returns nothing for pure garbage', () => {
    expect(parseNvidiaCsv(fixture('nvidia-garbage.txt'))).toEqual([]);
  });

  it('treats [N/A] driver and unreadable free memory as null', () => {
    const gpus = parseNvidiaCsv('Test GPU, 8192, [N/A], [N/A]');
    expect(gpus[0]?.driver).toBeNull();
    expect(gpus[0]?.vramFreeGb).toBeNull();
    expect(gpus[0]?.vramTotalGb).toBe(8);
  });
});

describe('createNvidiaProbe', () => {
  it('returns readings from a successful run', async () => {
    const probe = createNvidiaProbe(fakeRunner({ 'nvidia-smi': ok(fixture('nvidia-single.txt')) }));
    const result = await probe.run();
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.gpus[0]?.vramTotalGb).toBe(24);
  });

  it('fails structured on garbage output', async () => {
    const probe = createNvidiaProbe(
      fakeRunner({ 'nvidia-smi': ok(fixture('nvidia-garbage.txt')) }),
    );
    const result = await probe.run();
    expect(result).toEqual({ ok: false, reason: 'no valid GPU rows in nvidia-smi output' });
  });

  it('propagates runner failures (timeout, missing tool)', async () => {
    const timeout = createNvidiaProbe(
      fakeRunner({ 'nvidia-smi': { ok: false, reason: 'timed out after 3000 ms' } }),
    );
    expect(await timeout.run()).toEqual({ ok: false, reason: 'timed out after 3000 ms' });
    const missing = createNvidiaProbe(fakeRunner({}));
    const result = await missing.run();
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toMatch(/ENOENT/);
  });
});
