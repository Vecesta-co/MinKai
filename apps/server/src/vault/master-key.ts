import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';
import { MASTER_KEY_BYTES } from './crypto.js';
import { VaultError } from './errors.js';

const hexKeySchema = z.string().regex(/^[0-9a-fA-F]{64}$/);

export const MASTER_KEY_FILENAME = 'master.key';
export const MASTER_KEY_ENV = 'MINKAI_MASTER_KEY';

export interface MasterKey {
  key: Buffer;
  source: 'env' | 'file' | 'memory';
}

export function writeMasterKeyFile(
  dataDir: string,
  key: Buffer,
  filename = MASTER_KEY_FILENAME,
): void {
  mkdirSync(dataDir, { recursive: true });
  // 0600 is enforced on POSIX. On Windows, chmod only toggles the read-only
  // flag; the file inherits the user profile's ACLs (documented best effort).
  writeFileSync(join(dataDir, filename), key.toString('hex'), { mode: 0o600 });
}

function parseHexKey(raw: string, origin: string): Buffer {
  const parsed = hexKeySchema.safeParse(raw.trim());
  if (!parsed.success) {
    throw new VaultError('bad-master-key', `${origin} must contain 64 hex characters (32 bytes).`);
  }
  return Buffer.from(parsed.data, 'hex');
}

export function resolveMasterKey(dataDir: string, envValue?: string): MasterKey {
  if (envValue !== undefined && envValue.trim() !== '') {
    return { key: parseHexKey(envValue, MASTER_KEY_ENV), source: 'env' };
  }
  if (dataDir === ':memory:') {
    return { key: randomBytes(MASTER_KEY_BYTES), source: 'memory' };
  }
  const path = join(dataDir, MASTER_KEY_FILENAME);
  if (existsSync(path)) {
    return { key: parseHexKey(readFileSync(path, 'utf8'), MASTER_KEY_FILENAME), source: 'file' };
  }
  const key = randomBytes(MASTER_KEY_BYTES);
  writeMasterKeyFile(dataDir, key);
  return { key, source: 'file' };
}
