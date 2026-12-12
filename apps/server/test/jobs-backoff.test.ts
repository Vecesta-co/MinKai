import { describe, expect, it } from 'vitest';
import { backoffDelay } from '../src/jobs/backoff.js';

describe('backoffDelay', () => {
  it('doubles exponentially from the base', () => {
    expect(backoffDelay(1, 500, 30000)).toBe(500);
    expect(backoffDelay(2, 500, 30000)).toBe(1000);
    expect(backoffDelay(3, 500, 30000)).toBe(2000);
    expect(backoffDelay(4, 500, 30000)).toBe(4000);
  });

  it('caps at the maximum', () => {
    expect(backoffDelay(20, 500, 30000)).toBe(30000);
  });

  it('treats non-positive attempts as the first delay', () => {
    expect(backoffDelay(0, 500, 30000)).toBe(500);
  });
});
