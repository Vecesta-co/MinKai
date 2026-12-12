import type { Tier } from '@minkai/shared';

export interface TierRule {
  tier: Tier;
  minVramGb: number;
  minRamGb: number;
}

// Thresholds are data: first matching rule wins, evaluated against the best
// GPU's VRAM (unified memory counts) and total system RAM.
export const TIER_RULES: readonly TierRule[] = [
  { tier: 'workstation', minVramGb: 24, minRamGb: 64 },
  { tier: 'high', minVramGb: 12, minRamGb: 32 },
  { tier: 'mid', minVramGb: 8, minRamGb: 16 },
  { tier: 'entry', minVramGb: 4, minRamGb: 8 },
];

export function computeTier(
  bestVramGb: number,
  totalRamGb: number,
  rules: readonly TierRule[] = TIER_RULES,
): Tier {
  for (const rule of rules) {
    if (bestVramGb >= rule.minVramGb && totalRamGb >= rule.minRamGb) return rule.tier;
  }
  return 'cpu-only';
}
