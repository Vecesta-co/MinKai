import { fileURLToPath } from 'node:url';
import { openDb } from '../../src/db/index.js';
import { runMigrations } from '../../src/db/migrate.js';
import { resolveMasterKey } from '../../src/vault/master-key.js';
import { KeyVault } from '../../src/vault/store.js';

// Runs in a child process so Windows libsql file handles are released on exit.
// usage: tsx vault-fixture.ts <seed|read>  (env: DATA_DIR, VAULT_PROVIDER, VAULT_KEY)
async function main(): Promise<void> {
  const mode = process.argv[2];
  const dataDir = process.env.DATA_DIR ?? '';
  const providerId = process.env.VAULT_PROVIDER ?? 'mock-hosted';
  const { db, client } = openDb(dataDir);
  try {
    await runMigrations(db, fileURLToPath(new URL('../../drizzle', import.meta.url)));
    const { key } = resolveMasterKey(dataDir);
    const vault = new KeyVault(db, key);
    if (mode === 'seed') {
      await vault.setKey(providerId, process.env.VAULT_KEY ?? '');
      process.stdout.write('seeded');
    } else {
      const value = await vault.getKey(providerId);
      const masked = await vault.getMasked(providerId);
      process.stdout.write(JSON.stringify({ value, last4: masked?.last4 ?? null }));
    }
  } finally {
    client.close();
  }
}

main().catch((error: unknown) => {
  process.stderr.write(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
