import { describe, expect, it } from 'vitest';
import { createAmdProbe, parseRocmJson } from '../src/hardware/amd.js';
import { fakeRunner, fixture, ok } from './hardware-helpers.js';

describe('parseRocmJson', () => {
  it('parses the ROCm golden fixture (bytes to GB, free = total - used)', () => {
    const gpus = parseRocmJson(fixture('rocm-single.json'));
    expect(gpus).toEqual([
      {
        vendor: 'amd',
        name: 'Radeon RX 7900 XTX',
        vramTotalGb: 24,
        vramFreeGb: 22,
        driver: null,
        backend: 'rocm',
        unifiedMemory: false,
        source: 'rocm-smi',
      },
    ]);
  });

  it('handles multiple cards', () => {
    const dual = {
      card0: JSON.parse(fixture('rocm-single.json')).card0,
      card1: {
        'Card model': 'Instinct MI210',
        'VRAM Total Memory (B)': '68719476736',
        'VRAM Total Used Memory (B)': '0',
      },
    };
    const gpus = parseRocmJson(JSON.stringify(dual));
    expect(gpus).toHaveLength(2);
    expect(gpus[1]?.name).toBe('Instinct MI210');
    expect(gpus[1]?.vramTotalGb).toBe(64);
    expect(gpus[1]?.vramFreeGb).toBe(64);
  });

  it('returns nothing for garbage output', () => {
    expect(parseRocmJson(fixture('rocm-garbage.txt'))).toEqual([]);
    expect(parseRocmJson('[]')).toEqual([]);
    expect(parseRocmJson('{"card0": "nonsense"}')).toEqual([]);
  });

  it('skips cards without a name or without VRAM totals', () => {
    const partial = {
      card0: { 'VRAM Total Memory (B)': '1000' },
      card1: { 'Card series': 'No Memory Card' },
    };
    expect(parseRocmJson(JSON.stringify(partial))).toEqual([]);
  });
});

describe('createAmdProbe', () => {
  it('returns readings from a successful run', async () => {
    const probe = createAmdProbe(fakeRunner({ 'rocm-smi': ok(fixture('rocm-single.json')) }));
    const result = await probe.run();
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.gpus[0]?.name).toBe('Radeon RX 7900 XTX');
  });

  it('fails structured on garbage output', async () => {
    const probe = createAmdProbe(fakeRunner({ 'rocm-smi': ok(fixture('rocm-garbage.txt')) }));
    expect(await probe.run()).toEqual({
      ok: false,
      reason: 'no valid GPU entries in rocm-smi output',
    });
  });

  it('propagates runner failures', async () => {
    const probe = createAmdProbe(
      fakeRunner({ 'rocm-smi': { ok: false, reason: 'timed out after 3000 ms' } }),
    );
    expect(await probe.run()).toEqual({ ok: false, reason: 'timed out after 3000 ms' });
  });
});
