import { z } from 'zod';
import { capabilitySchema } from './schemas.js';
import { assertSafeJsonValue, assertTextSize, MAX_JSON_BYTES, parseSafeJson } from './safe-json.js';

export const PRESET_FILE_VERSION = 1;
export const MAX_PRESETS = 500;

const tagSchema = z.string().trim().min(1).max(24);
const paramsSchema = z
  .record(z.string(), z.unknown())
  .refine((params) => Object.keys(params).length <= 100, 'Too many parameters.');

export const presetSchema = z
  .object({
    id: z.string().min(1).max(100),
    name: z.string().trim().min(1).max(80),
    prompt: z.string().min(1).max(8_000),
    negativePrompt: z.string().max(8_000).default(''),
    providerId: z.string().min(1).max(100),
    modelId: z.string().min(1).max(100),
    capability: capabilitySchema,
    params: paramsSchema.default({}),
    inputs: z.array(z.string().min(1).max(100)).max(8).default([]),
    seed: z.number().int().nonnegative().max(4_294_967_295).optional(),
    tags: z.array(tagSchema).max(8).default([]),
    favorite: z.boolean().default(false),
    createdAt: z.iso.datetime(),
    updatedAt: z.iso.datetime(),
  })
  .strict();
export type Preset = z.infer<typeof presetSchema>;

export const createPresetBodySchema = presetSchema
  .omit({ id: true, createdAt: true, updatedAt: true })
  .strict();
export type CreatePresetBody = z.infer<typeof createPresetBodySchema>;

export const updatePresetBodySchema = createPresetBodySchema.partial().strict();
export type UpdatePresetBody = z.infer<typeof updatePresetBodySchema>;

export const setPresetFavoriteBodySchema = z.object({ favorite: z.boolean() }).strict();
export type SetPresetFavoriteBody = z.infer<typeof setPresetFavoriteBodySchema>;

export const presetIdParamsSchema = z
  .object({
    id: z.string().min(1).max(100),
  })
  .strict();

export const presetImportBodySchema = z
  .object({
    content: z.string().min(1).max(MAX_JSON_BYTES),
  })
  .strict();

export const presetImportResultSchema = z
  .object({
    imported: z.number().int().nonnegative(),
  })
  .strict();
export type PresetImportResult = z.infer<typeof presetImportResultSchema>;

export const presetListQuerySchema = z
  .object({
    q: z.string().trim().max(100).optional(),
    tag: z.string().trim().max(24).optional(),
    favorite: z
      .enum(['true', 'false'])
      .transform((value) => value === 'true')
      .optional(),
    limit: z.coerce.number().int().min(1).max(MAX_PRESETS).optional(),
  })
  .strict();
export type PresetListQuery = z.infer<typeof presetListQuerySchema>;
export type PresetListQueryInput = z.input<typeof presetListQuerySchema>;

export const presetFileSchema = z
  .object({
    version: z.literal(PRESET_FILE_VERSION),
    presets: z.array(presetSchema).max(MAX_PRESETS),
  })
  .strict()
  .superRefine((file, ctx) => {
    const ids = new Set<string>();
    for (const [index, preset] of file.presets.entries()) {
      if (ids.has(preset.id))
        ctx.addIssue({
          code: 'custom',
          message: `Duplicate preset id ${preset.id}.`,
          path: ['presets', index, 'id'],
        });
      ids.add(preset.id);
    }
  });
export type PresetFile = z.infer<typeof presetFileSchema>;

export function parsePresetFile(raw: unknown): PresetFile {
  assertSafeJsonValue(raw);
  return presetFileSchema.parse(raw);
}

export function parsePresetFileText(text: string): PresetFile {
  return parsePresetFile(parseSafeJson(text, MAX_JSON_BYTES));
}

export function serializePresetFile(presets: readonly Preset[]): string {
  const file = presetFileSchema.parse({ version: PRESET_FILE_VERSION, presets });
  const text = `${JSON.stringify(file, null, 2)}\n`;
  assertTextSize(text, MAX_JSON_BYTES);
  return text;
}

export function normalizePresetTags(tags: readonly string[]): string[] {
  return [...new Set(tags.map((tag) => tag.trim().toLowerCase()).filter(Boolean))].slice(0, 8);
}

export function matchesPreset(
  preset: Preset,
  query: string,
  tag?: string,
  favorite?: boolean,
): boolean {
  if (favorite !== undefined && preset.favorite !== favorite) return false;
  if (tag && !preset.tags.some((candidate) => candidate.toLowerCase() === tag.toLowerCase()))
    return false;
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  return [
    preset.name,
    preset.prompt,
    preset.negativePrompt,
    preset.modelId,
    preset.providerId,
    ...preset.tags,
  ].some((value) => value.toLowerCase().includes(needle));
}
