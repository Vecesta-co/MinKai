import { describe, expect, it } from 'vitest';
import {
  asProviderError,
  isProviderError,
  ProviderError,
  providerErrorCodes,
} from '../src/errors.js';

describe('ProviderError taxonomy', () => {
  it('marks transient codes retryable and permanent codes not', () => {
    const retryable = new Set(['rate-limit', 'provider-down', 'timeout']);
    for (const code of providerErrorCodes) {
      const error = new ProviderError(code, 'probe');
      expect(error.retryable).toBe(retryable.has(code));
      expect(error.code).toBe(code);
      expect(error.name).toBe('ProviderError');
    }
  });

  it('allows an explicit retryable override', () => {
    expect(
      new ProviderError('provider-down', 'gone for good', { retryable: false }).retryable,
    ).toBe(false);
    expect(new ProviderError('auth', 'retry after re-auth', { retryable: true }).retryable).toBe(
      true,
    );
  });

  it('serializes to info without losing the retryable flag', () => {
    const error = new ProviderError('timeout', 'too slow', { details: { afterMs: 1000 } });
    expect(error.toInfo()).toEqual({ code: 'timeout', message: 'too slow', retryable: true });
    expect(error.details).toEqual({ afterMs: 1000 });
  });

  it('preserves cause', () => {
    const cause = new Error('socket hang up');
    const error = new ProviderError('provider-down', 'wrapped', { cause });
    expect(error.cause).toBe(cause);
  });

  it('isProviderError narrows correctly', () => {
    expect(isProviderError(new ProviderError('auth', 'x'))).toBe(true);
    expect(isProviderError(new Error('x'))).toBe(false);
    expect(isProviderError(null)).toBe(false);
  });

  it('asProviderError passes through and wraps foreign errors', () => {
    const original = new ProviderError('auth', 'no');
    expect(asProviderError(original)).toBe(original);
    const wrapped = asProviderError(new Error('boom'));
    expect(wrapped.code).toBe('provider-down');
    expect(wrapped.retryable).toBe(true);
    expect(wrapped.message).toBe('boom');
    expect(asProviderError('string failure').message).toBe('Unknown provider failure');
  });
});
