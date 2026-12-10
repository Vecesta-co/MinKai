import { describe, expect, it } from 'vitest';
import {
  BENCH_P95_BUDGET_MS,
  summarizeFrames,
} from '../src/components/canvas/bench/bench-runner';

describe('bench runner stats', () => {
  it('reports p50, p95, and max from sorted frame samples', () => {
    expect(summarizeFrames([50, 10, 40, 20, 30])).toEqual({ p50: 30, p95: 50, max: 50 });
  });

  it('rounds measurements to two decimals', () => {
    const stats = summarizeFrames([1.234, 2.345, 3.456, 4.567]);
    expect(stats.p50).toBe(2.35);
    expect(stats.p95).toBe(4.57);
    expect(stats.max).toBe(4.57);
  });

  it('returns zeros for no samples', () => {
    expect(summarizeFrames([])).toEqual({ p50: 0, p95: 0, max: 0 });
  });

  it('pins the Phase 7 p95 gate at 32 ms', () => {
    expect(BENCH_P95_BUDGET_MS).toBe(32);
  });
});
