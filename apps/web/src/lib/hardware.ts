import type { FitVerdict, Tier } from '@minkai/shared';

export const TIER_LABELS: Record<Tier, string> = {
  'cpu-only': 'CPU only',
  entry: 'Entry',
  mid: 'Mid',
  high: 'High',
  workstation: 'Workstation',
};

export const VERDICT_LABELS: Record<FitVerdict, string> = {
  'runs-well': 'Runs well',
  'runs-slow': 'Runs slow',
  'wont-fit': "Won't fit",
  unknown: 'Unknown',
};

export function formatGb(value: number): string {
  const rounded = Math.round(value * 10) / 10;
  return `${Number.isInteger(rounded) ? rounded : rounded.toFixed(1)} GB`;
}
