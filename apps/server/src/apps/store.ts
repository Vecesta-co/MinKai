import { desc, eq } from 'drizzle-orm';
import {
  MAX_STORED_APPS,
  appRecordSchema,
  parseAppDefinition,
  type AppDefinition,
  type AppRecord,
  type AppSource,
} from '@minkai/shared';
import type { Db } from '../db/index.js';
import { apps } from '../db/schema.js';
import { AppError } from '../errors.js';

interface AppRow {
  id: string;
  definition: string;
  source: string;
  createdAt: string;
  updatedAt: string;
}

function toRecord(row: AppRow): AppRecord {
  const raw: unknown = JSON.parse(row.definition);
  return appRecordSchema.parse({
    definition: parseAppDefinition(raw),
    source: row.source,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  });
}

export class AppStore {
  constructor(private readonly db: Db) {}

  async list(): Promise<AppRecord[]> {
    const rows = await this.db.select().from(apps).orderBy(desc(apps.updatedAt));
    return rows.map(toRecord);
  }

  async get(id: string): Promise<AppRecord | null> {
    const rows = await this.db.select().from(apps).where(eq(apps.id, id)).limit(1);
    const row = rows[0];
    return row ? toRecord(row) : null;
  }

  async create(definition: AppDefinition, source: AppSource): Promise<AppRecord> {
    if (await this.get(definition.id)) {
      throw new AppError(409, 'APP_EXISTS', `An App with id ${definition.id} already exists.`);
    }
    const rows = await this.db.select({ id: apps.id }).from(apps);
    if (rows.length >= MAX_STORED_APPS) {
      throw new AppError(
        409,
        'APP_LIMIT',
        `The library can contain at most ${MAX_STORED_APPS} imported or published Apps.`,
      );
    }
    const now = new Date().toISOString();
    await this.db.insert(apps).values({
      id: definition.id,
      definition: JSON.stringify(definition),
      source,
      createdAt: now,
      updatedAt: now,
    });
    const created = await this.get(definition.id);
    if (!created)
      throw new AppError(500, 'APP_STORE', 'The App could not be read back after saving.');
    return created;
  }

  async delete(id: string): Promise<boolean> {
    const rows = await this.db.delete(apps).where(eq(apps.id, id)).returning({ id: apps.id });
    return rows.length > 0;
  }
}
