import { describe, expect, it } from 'vitest';
import { describeError } from '../src/lib/provider-error';

describe('describeError', () => {
  it('maps auth failures to a fix-key action', () => {
    const g = describeError('auth', '401 unauthorized');
    expect(g.title).toBe('API key needed');
    expect(g.action).toBe('fix-key');
    expect(g.actionLabel).toBe('Fix API key');
    expect(g.message).toMatch(/API key/i);
  });

  it('maps rate limiting and timeouts to retry', () => {
    expect(describeError('rate-limit').action).toBe('retry');
    expect(describeError('rate-limit').title).toBe('Rate limited');
    expect(describeError('timeout').action).toBe('retry');
    expect(describeError('timeout').title).toBe('Timed out');
  });

  it('maps provider-down to a plain-language retry', () => {
    const g = describeError('provider-down', 'ECONNREFUSED');
    expect(g.title).toBe('Provider unavailable');
    expect(g.action).toBe('retry');
    expect(g.actionLabel).toBe('Retry');
  });

  it('maps unsupported capability to switch-model', () => {
    const g = describeError('unsupported');
    expect(g.action).toBe('switch-model');
    expect(g.actionLabel).toBe('Switch model');
  });

  it('maps validation codes to retry with a settings message', () => {
    expect(describeError('invalid-input').title).toBe('Settings rejected');
    expect(describeError('VALIDATION_ERROR').action).toBe('retry');
  });

  it('maps canceled to no action', () => {
    const g = describeError('canceled');
    expect(g.title).toBe('Canceled');
    expect(g.action).toBe('none');
    expect(g.actionLabel).toBeNull();
  });

  it('falls back to a generic retry for unknown codes', () => {
    const g = describeError('SOMETHING_NEW');
    expect(g.title).toBe('Generation failed');
    expect(g.action).toBe('retry');
  });

  it('shows only the first line of provider text, never a stack', () => {
    const g = describeError(
      'provider-down',
      'boom\n    at fn (file.js:1:1)\n    at other (file.js:2:2)',
    );
    expect(g.detail).toBe('boom');
    expect(g.detail).not.toContain('at fn');
  });

  it('trims long detail lines to a bounded length', () => {
    const long = 'x'.repeat(400);
    const g = describeError('provider-down', long);
    expect(g.detail?.length).toBeLessThanOrEqual(240);
    expect(g.detail?.endsWith('…')).toBe(true);
  });

  it('returns null detail when there is no provider text', () => {
    expect(describeError('auth').detail).toBeNull();
    expect(describeError('auth', '   ').detail).toBeNull();
  });
});
