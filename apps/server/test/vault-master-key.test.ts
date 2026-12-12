import { randomBytes } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { MASTER_KEY_BYTES } from '../src/vault/crypto.js';
import { VaultError } from '../src/vault/errors.js';
import {
  MASTER_KEY_ENV,
  MASTER_KEY_FILENAME,
  resolveMasterKey,
  writeMasterKeyFile,
} from '../src/vault/master-key.js';

let dir: string | undefined;

function tempDir(): string {
  dir = mkdtempSync(join(tmpdir(), 'minkai-vault-'));
  return dir;
}

afterEach(() => {
  if (dir) rmSync(dir, { recursive: true, force: true });
  dir = undefined;
});

describe('resolveMasterKey', () => {
  it('generates and persists a 32-byte key when none exists', () => {
    const dataDir = tempDir();
    const first = resolveMasterKey(dataDir);
    expect(first.source).toBe('file');
    expect(first.key).toHaveLength(MASTER_KEY_BYTES);
    const onDisk = readFileSync(join(dataDir, MASTER_KEY_FILENAME), 'utf8');
    expect(onDisk).toMatch(/^[0-9a-f]{64}$/);
    const second = resolveMasterKey(dataDir);
    expect(second.key.equals(first.key)).toBe(true);
  });

  it('prefers a valid env key over the file', () => {
    const dataDir = tempDir();
    const envKey = randomBytes(MASTER_KEY_BYTES).toString('hex');
    const resolved = resolveMasterKey(dataDir, envKey);
    expect(resolved.source).toBe('env');
    expect(resolved.key.toString('hex')).toBe(envKey);
  });

  it('rejects a malformed env key', () => {
    expect(() => resolveMasterKey(tempDir(), 'too-short')).toThrow(VaultError);
    try {
      resolveMasterKey(tempDir(), 'zz'.repeat(32));
    } catch (error) {
      expect((error as VaultError).code).toBe('bad-master-key');
      expect((error as Error).message).toContain(MASTER_KEY_ENV);
    }
  });

  it('rejects a malformed key file', () => {
    const dataDir = tempDir();
    writeFileSync(join(dataDir, MASTER_KEY_FILENAME), 'garbage');
    expect(() => resolveMasterKey(dataDir)).toThrow(VaultError);
  });

  it('uses an ephemeral key for :memory: without touching disk', () => {
    const resolved = resolveMasterKey(':memory:');
    expect(resolved.source).toBe('memory');
    expect(resolved.key).toHaveLength(MASTER_KEY_BYTES);
  });

  it('writeMasterKeyFile creates the directory and hex content', () => {
    const dataDir = join(tempDir(), 'nested');
    const key = randomBytes(MASTER_KEY_BYTES);
    writeMasterKeyFile(dataDir, key);
    expect(readFileSync(join(dataDir, MASTER_KEY_FILENAME), 'utf8')).toBe(key.toString('hex'));
  });
});
