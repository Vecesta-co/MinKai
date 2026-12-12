import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { openDb } from '../src/db/index.js';
import { runMigrations } from '../src/db/migrate.js';

const migrationsFolder = fileURLToPath(new URL('../drizzle', import.meta.url));

describe('migrations', () => {
  it('apply on an empty DB and are idempotent on re-run', async () => {
    const { db, client } = openDb(':memory:');
    try {
      await runMigrations(db, migrationsFolder);
      const tables = await client.execute(
        "SELECT name FROM sqlite_master WHERE type='table' ORDER BY name",
      );
      const names = tables.rows.map((row) => String(row.name));
      expect(names).toEqual(
        expect.arrayContaining([
          'settings',
          'providers',
          'jobs',
          'assets',
          'projects',
          'apps',
          'presets',
        ]),
      );

      const before = await client.execute('SELECT COUNT(*) AS n FROM __drizzle_migrations');
      await runMigrations(db, migrationsFolder);
      const after = await client.execute('SELECT COUNT(*) AS n FROM __drizzle_migrations');
      expect(after.rows[0]?.n).toBe(before.rows[0]?.n);

      const tablesAgain = await client.execute(
        "SELECT name FROM sqlite_master WHERE type='table' ORDER BY name",
      );
      expect(tablesAgain.rows.map((row) => String(row.name))).toEqual(names);
    } finally {
      client.close();
    }
  });
});
