import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { decryptSecret, encryptSecret, MASTER_KEY_BYTES } from '../src/vault/crypto.js';
import { VaultError } from '../src/vault/errors.js';

const key = randomBytes(MASTER_KEY_BYTES);
const secret = 'sk-live-abc123-very-secret';

describe('vault crypto', () => {
  it('round-trips a secret', () => {
    expect(decryptSecret(encryptSecret(secret, key), key)).toBe(secret);
  });

  it('round-trips unicode and empty strings', () => {
    for (const value of ['clé-🔑-secrète', '']) {
      expect(decryptSecret(encryptSecret(value, key), key)).toBe(value);
    }
  });

  it('uses a fresh IV per encryption', () => {
    const a = JSON.parse(encryptSecret(secret, key)) as { iv: string };
    const b = JSON.parse(encryptSecret(secret, key)) as { iv: string };
    expect(a.iv).not.toBe(b.iv);
  });

  it('rejects a wrong master key', () => {
    const envelope = encryptSecret(secret, key);
    const wrong = randomBytes(MASTER_KEY_BYTES);
    expect(() => decryptSecret(envelope, wrong)).toThrow(VaultError);
    try {
      decryptSecret(envelope, wrong);
    } catch (error) {
      expect((error as VaultError).code).toBe('decrypt-failed');
      expect((error as Error).message).not.toContain(secret);
    }
  });

  it('detects tampering with data, tag, and iv', () => {
    const envelope = encryptSecret(secret, key);
    for (const field of ['data', 'tag', 'iv'] as const) {
      const parsed = JSON.parse(envelope) as Record<string, string>;
      const bytes = Buffer.from(parsed[field] ?? '', 'base64');
      bytes[0] = (bytes[0] ?? 0) ^ 0xff;
      parsed[field] = bytes.toString('base64');
      expect(() => decryptSecret(JSON.stringify(parsed), key)).toThrow(VaultError);
    }
  });

  it('rejects malformed envelopes without leaking content', () => {
    for (const bad of ['not json', '{}', JSON.stringify({ v: 2, iv: 'a', tag: 'b', data: 'c' })]) {
      try {
        decryptSecret(bad, key);
        expect.unreachable('should have thrown');
      } catch (error) {
        expect(error).toBeInstanceOf(VaultError);
        expect((error as VaultError).code).toBe('bad-envelope');
      }
    }
  });
});
