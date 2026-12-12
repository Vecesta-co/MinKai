import { randomUUID } from 'node:crypto';
import { CATALOG } from '@minkai/catalog';
import {
  MAX_PRESETS,
  SafeJsonError,
  matchesPreset,
  normalizePresetTags,
  parsePresetFileText,
  presetSchema,
  serializePresetFile,
  type CreatePresetBody,
  type Preset,
  type PresetImportResult,
  type PresetListQuery,
  type SetPresetFavoriteBody,
  type UpdatePresetBody,
} from '@minkai/shared';
import { ZodError } from 'zod';
import { AppError } from '../errors.js';
import { PresetStore } from './store.js';

function validate(preset: Preset): Preset {
  const model = CATALOG.find((candidate) => candidate.id === preset.modelId);
  if (!model) throw new AppError(400, 'UNKNOWN_MODEL', `Unknown model: ${preset.modelId}`);
  if (model.provider !== preset.providerId) {
    throw new AppError(
      400,
      'PRESET_PROVIDER_MISMATCH',
      `Model ${preset.modelId} is served by ${model.provider}.`,
    );
  }
  if (!model.capabilities.includes(preset.capability)) {
    throw new AppError(
      400,
      'UNSUPPORTED_CAPABILITY',
      `Model ${preset.modelId} does not support ${preset.capability}.`,
    );
  }
  try {
    model.paramsSchema.parse(preset.params);
  } catch (error) {
    if (error instanceof ZodError) {
      throw new AppError(
        400,
        'INVALID_PRESET_PARAMS',
        'Preset parameters do not match the selected model.',
        error.issues,
      );
    }
    throw error;
  }
  return preset;
}

function parseImport(content: string): Preset[] {
  try {
    return parsePresetFileText(content).presets;
  } catch (error) {
    if (error instanceof SafeJsonError) {
      throw new AppError(
        400,
        error.code === 'TOO_LARGE' ? 'PRESET_TOO_LARGE' : 'INVALID_PRESET_FILE',
        error.message,
      );
    }
    if (error instanceof ZodError) {
      throw new AppError(
        400,
        'INVALID_PRESET_FILE',
        'Preset file validation failed.',
        error.issues,
      );
    }
    throw error;
  }
}

export class PresetService {
  constructor(private readonly store: PresetStore) {}

  async list(query: PresetListQuery): Promise<Preset[]> {
    const matches = (await this.store.list()).filter((preset) =>
      matchesPreset(preset, query.q ?? '', query.tag, query.favorite),
    );
    return query.limit === undefined ? matches : matches.slice(0, query.limit);
  }

  async get(id: string): Promise<Preset> {
    const preset = await this.store.get(id);
    if (!preset) throw new AppError(404, 'PRESET_NOT_FOUND', `Unknown preset: ${id}`);
    return preset;
  }

  async create(body: CreatePresetBody): Promise<Preset> {
    const now = new Date().toISOString();
    const preset = validate(
      presetSchema.parse({
        ...body,
        id: randomUUID(),
        tags: normalizePresetTags(body.tags),
        createdAt: now,
        updatedAt: now,
      }),
    );
    return this.store.create(preset);
  }

  async update(id: string, patch: UpdatePresetBody): Promise<Preset> {
    const current = await this.get(id);
    const preset = validate(
      presetSchema.parse({
        ...current,
        ...patch,
        id: current.id,
        tags: patch.tags === undefined ? current.tags : normalizePresetTags(patch.tags),
        createdAt: current.createdAt,
        updatedAt: new Date().toISOString(),
      }),
    );
    if (!(await this.store.update(preset)))
      throw new AppError(404, 'PRESET_NOT_FOUND', `Unknown preset: ${id}`);
    return preset;
  }

  async setFavorite(id: string, body: SetPresetFavoriteBody): Promise<Preset> {
    return this.update(id, { favorite: body.favorite });
  }

  async remove(id: string): Promise<void> {
    if (!(await this.store.delete(id)))
      throw new AppError(404, 'PRESET_NOT_FOUND', `Unknown preset: ${id}`);
  }

  async export(query: PresetListQuery = {}): Promise<string> {
    try {
      return serializePresetFile(await this.list(query));
    } catch (error) {
      if (error instanceof SafeJsonError && error.code === 'TOO_LARGE') {
        throw new AppError(
          413,
          'PRESET_EXPORT_TOO_LARGE',
          'This export exceeds 512 KiB. Filter the library or export fewer presets.',
        );
      }
      throw error;
    }
  }

  async import(content: string): Promise<PresetImportResult> {
    const imported = parseImport(content).map(validate);
    const existing = await this.store.list();
    const existingIds = new Set(existing.map((preset) => preset.id));
    const duplicate = imported.find((preset) => existingIds.has(preset.id));
    if (duplicate)
      throw new AppError(409, 'PRESET_EXISTS', `A preset with id ${duplicate.id} already exists.`);
    if (existing.length + imported.length > MAX_PRESETS) {
      throw new AppError(
        409,
        'PRESET_LIMIT',
        `The library can contain at most ${MAX_PRESETS} presets.`,
      );
    }
    for (const preset of imported) await this.store.create(preset);
    return { imported: imported.length };
  }
}
