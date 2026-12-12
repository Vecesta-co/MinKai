import { describe, expect, it } from 'vitest';
import { computeTier, TIER_RULES } from '../src/hardware/tiers.js';

describe('computeTier boundaries', () => {
  const cases: [vram: number, ram: number, expected: string][] = [
    [24, 64, 'workstation'],
    [48, 128, 'workstation'],
    [23.99, 64, 'high'],
    [24, 63.99, 'high'],
    [12, 32, 'high'],
    [11.99, 32, 'mid'],
    [12, 31.99, 'mid'],
    [8, 16, 'mid'],
    [7.99, 16, 'entry'],
    [8, 15.99, 'entry'],
    [4, 8, 'entry'],
    [3.99, 8, 'cpu-only'],
    [4, 7.99, 'cpu-only'],
    [0, 128, 'cpu-only'],
    [96, 7.99, 'cpu-only'],
  ];

  it.each(cases)('VRAM %s GB + RAM %s GB → %s', (vram, ram, expected) => {
    expect(computeTier(vram, ram)).toBe(expected);
  });

  it('uses threshold data, not hard-coded logic', () => {
    const custom = [{ tier: 'mid' as const, minVramGb: 2, minRamGb: 4 }];
    expect(computeTier(2, 4, custom)).toBe('mid');
    expect(computeTier(1.9, 4, custom)).toBe('cpu-only');
    expect(TIER_RULES.map((rule) => rule.tier)).toEqual(['workstation', 'high', 'mid', 'entry']);
  });
});
