import { randomBytes } from 'node:crypto';
import { existsSync, renameSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseConfig } from '../config.js';
import { openDb } from '../db/index.js';
import { runMigrations } from '../db/migrate.js';
import { MASTER_KEY_BYTES } from '../vault/crypto.js';
import {
  MASTER_KEY_ENV,
  MASTER_KEY_FILENAME,
  resolveMasterKey,
  writeMasterKeyFile,
} from '../vault/master-key.js';
import { KeyVault } from '../vault/store.js';

const STAGED_FILENAME = `${MASTER_KEY_FILENAME}.new`;
const BACKUP_FILENAME = `${MASTER_KEY_FILENAME}.bak`;

async function main(): Promise<void> {
  const config = parseConfig(process.env);
  if (process.env[MASTER_KEY_ENV] !== undefined && process.env[MASTER_KEY_ENV] !== '') {
    process.stderr.write(
      `Refusing to rotate: ${MASTER_KEY_ENV} is set. Unset it to rotate the file-based key, or replace the env value yourself.\n`,
    );
    process.exit(1);
  }
  if (config.dataDir === ':memory:') {
    process.stderr.write('Refusing to rotate: DATA_DIR is :memory: (no persisted keys).\n');
    process.exit(1);
  }

  const { db, client } = openDb(config.dataDir);
  try {
    await runMigrations(db, fileURLToPath(new URL('../../drizzle', import.meta.url)));
    const { key: oldKey, source } = resolveMasterKey(config.dataDir);
    if (source !== 'file') {
      process.stderr.write('Refusing to rotate: master key is not file-based.\n');
      process.exit(1);
    }
    const newKey = randomBytes(MASTER_KEY_BYTES);
    const vault = new KeyVault(db, oldKey);

    // Stage the new key first; only swap it in after the DB re-encrypt commits.
    writeMasterKeyFile(config.dataDir, newKey, STAGED_FILENAME);
    let count: number;
    try {
      count = await vault.rotate(newKey);
    } catch (error) {
      rmSync(join(config.dataDir, STAGED_FILENAME), { force: true });
      throw error;
    }
    const keyPath = join(config.dataDir, MASTER_KEY_FILENAME);
    const backupPath = join(config.dataDir, BACKUP_FILENAME);
    if (existsSync(keyPath)) renameSync(keyPath, backupPath);
    renameSync(join(config.dataDir, STAGED_FILENAME), keyPath);
    process.stdout.write(
      `Rotated ${count} provider key(s). Previous master key kept at ${BACKUP_FILENAME}; delete it once you have verified the app starts.\n`,
    );
  } finally {
    client.close();
  }
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  process.stderr.write(`Rotation failed: ${message}\n`);
  process.exit(1);
});
