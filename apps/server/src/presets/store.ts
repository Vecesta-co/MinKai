import { desc, eq } from 'drizzle-orm';
import { MAX_PRESETS, presetSchema, type Preset } from '@minkai/shared';
import type { Db } from '../db/index.js';
import { presets } from '../db/schema.js';
import { AppError } from '../errors.js';

interface PresetRow {
  id: string;
  definition: string;
  createdAt: string;
  updatedAt: string;
}

function toPreset(row: PresetRow): Preset {
  return presetSchema.parse(JSON.parse(row.definition));
}

export class PresetStore {
  constructor(private readonly db: Db) {}

  async list(): Promise<Preset[]> {
    const rows = await this.db.select().from(presets).orderBy(desc(presets.updatedAt));
    return rows.map(toPreset);
  }

  async get(id: string): Promise<Preset | null> {
    const rows = await this.db.select().from(presets).where(eq(presets.id, id)).limit(1);
    const row = rows[0];
    return row ? toPreset(row) : null;
  }

  async create(preset: Preset): Promise<Preset> {
    if (await this.get(preset.id)) {
      throw new AppError(409, 'PRESET_EXISTS', `A preset with id ${preset.id} already exists.`);
    }
    if ((await this.list()).length >= MAX_PRESETS) {
      throw new AppError(
        409,
        'PRESET_LIMIT',
        `The library can contain at most ${MAX_PRESETS} presets.`,
      );
    }
    await this.db.insert(presets).values({
      id: preset.id,
      definition: JSON.stringify(preset),
      createdAt: preset.createdAt,
      updatedAt: preset.updatedAt,
    });
    const created = await this.get(preset.id);
    if (!created)
      throw new AppError(500, 'PRESET_STORE', 'The preset could not be read back after saving.');
    return created;
  }

  async update(preset: Preset): Promise<boolean> {
    const rows = await this.db
      .update(presets)
      .set({
        definition: JSON.stringify(preset),
        updatedAt: preset.updatedAt,
      })
      .where(eq(presets.id, preset.id))
      .returning({ id: presets.id });
    return rows.length > 0;
  }

  async delete(id: string): Promise<boolean> {
    const rows = await this.db
      .delete(presets)
      .where(eq(presets.id, id))
      .returning({ id: presets.id });
    return rows.length > 0;
  }
}
