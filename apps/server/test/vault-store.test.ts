import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { openDb, type Db } from '../src/db/index.js';
import { runMigrations } from '../src/db/migrate.js';
import { MASTER_KEY_BYTES } from '../src/vault/crypto.js';
import { VaultError } from '../src/vault/errors.js';
import { KeyVault } from '../src/vault/store.js';

let cleanup: (() => Promise<void>) | undefined;

async function makeVault(
  masterKey = randomBytes(MASTER_KEY_BYTES),
): Promise<{ vault: KeyVault; db: Db; masterKey: Buffer }> {
  const { db, client } = openDb(':memory:');
  await runMigrations(db, fileURLToPath(new URL('../drizzle', import.meta.url)));
  cleanup = async () => {
    client.close();
  };
  return { vault: new KeyVault(db, masterKey), db, masterKey };
}

afterEach(async () => {
  await cleanup?.();
  cleanup = undefined;
});

const SECRET = 'sk-live-super-secret-key-9876';

describe('KeyVault', () => {
  it('stores a key and returns only the last 4', async () => {
    const { vault } = await makeVault();
    const masked = await vault.setKey('mock-hosted', SECRET);
    expect(masked).toEqual({
      providerId: 'mock-hosted',
      last4: '9876',
      updatedAt: masked.updatedAt,
    });
    expect(JSON.stringify(masked)).not.toContain(SECRET);
    expect(await vault.getKey('mock-hosted')).toBe(SECRET);
  });

  it('never exposes the full key through masked reads or lists', async () => {
    const { vault } = await makeVault();
    await vault.setKey('a', SECRET);
    await vault.setKey('b', 'another-secret-key-abcd');
    const masked = await vault.getMasked('a');
    const list = await vault.listMasked();
    const serialized = JSON.stringify({ masked, list });
    expect(serialized).not.toContain(SECRET);
    expect(serialized).not.toContain('another-secret-key');
    expect(list).toHaveLength(2);
    expect(list.map((entry) => entry.last4).sort()).toEqual(['9876', 'abcd']);
  });

  it('overwrites an existing key', async () => {
    const { vault } = await makeVault();
    await vault.setKey('a', SECRET);
    await vault.setKey('a', 'replacement-key-1234');
    expect(await vault.getKey('a')).toBe('replacement-key-1234');
    expect((await vault.getMasked('a'))?.last4).toBe('1234');
    expect(await vault.listMasked()).toHaveLength(1);
  });

  it('returns null for missing keys and deletes idempotently', async () => {
    const { vault } = await makeVault();
    expect(await vault.getKey('missing')).toBeNull();
    expect(await vault.getMasked('missing')).toBeNull();
    expect(await vault.deleteKey('missing')).toBe(false);
    await vault.setKey('a', SECRET);
    expect(await vault.deleteKey('a')).toBe(true);
    expect(await vault.getKey('a')).toBeNull();
  });

  it('rotate re-encrypts every row for the new key only', async () => {
    const { vault, db, masterKey } = await makeVault();
    await vault.setKey('a', SECRET);
    await vault.setKey('b', 'second-secret-key-wxyz');
    const newKey = randomBytes(MASTER_KEY_BYTES);
    expect(await vault.rotate(newKey)).toBe(2);

    const rotated = new KeyVault(db, newKey);
    expect(await rotated.getKey('a')).toBe(SECRET);
    expect(await rotated.getKey('b')).toBe('second-secret-key-wxyz');
    expect((await rotated.getMasked('a'))?.last4).toBe('9876');

    const stale = new KeyVault(db, masterKey);
    await expect(stale.getKey('a')).rejects.toThrow(VaultError);
  });

  it('rotate with a wrong old key fails before writing anything', async () => {
    const { vault, db, masterKey } = await makeVault();
    await vault.setKey('a', SECRET);
    const wrongVault = new KeyVault(db, randomBytes(MASTER_KEY_BYTES));
    await expect(wrongVault.rotate(randomBytes(MASTER_KEY_BYTES))).rejects.toThrow(VaultError);
    // Original vault still reads the row: nothing was partially updated.
    expect(await new KeyVault(db, masterKey).getKey('a')).toBe(SECRET);
  });

  it('decrypt failures never include the plaintext or envelope', async () => {
    const { vault, db } = await makeVault();
    await vault.setKey('a', SECRET);
    const wrong = new KeyVault(db, randomBytes(MASTER_KEY_BYTES));
    try {
      await wrong.getKey('a');
      expect.unreachable('should have thrown');
    } catch (error) {
      const message = (error as Error).message;
      expect(message).not.toContain(SECRET);
      expect(message).not.toContain('9876');
    }
  });
});
