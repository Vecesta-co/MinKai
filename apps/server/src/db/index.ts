import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createClient, type Client } from '@libsql/client';
import { drizzle, type LibSQLDatabase } from 'drizzle-orm/libsql';
import * as schema from './schema.js';

export type Db = LibSQLDatabase<typeof schema>;

export function openDb(dataDir: string): { db: Db; client: Client } {
  const inMemory = dataDir === ':memory:';
  if (!inMemory) mkdirSync(dataDir, { recursive: true });
  const url = inMemory ? ':memory:' : pathToFileURL(join(dataDir, 'minkai.db')).href;
  const client = createClient({ url });
  const db = drizzle(client, { schema });
  return { db, client };
}
