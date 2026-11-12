import { migrate } from 'drizzle-orm/libsql/migrator';
import type { Db } from './index.js';

export async function runMigrations(db: Db, migrationsFolder: string): Promise<void> {
  await migrate(db, { migrationsFolder });
}
