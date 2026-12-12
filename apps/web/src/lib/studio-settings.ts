import { z } from 'zod';
import {
  cinemaSettingsSchema,
  type CinemaSettings,
  type Job,
  type ModelInfo,
  type Preset,
} from '@minkai/shared';
import { MANAGED_KEYS } from './param-schema';

export type StudioMode = 'image' | 'video';

export interface StudioSettings {
  mode: StudioMode;
  modelId: string;
  prompt: string;
  negativePrompt: string;
  // Generated (non-managed) parameter values, e.g. steps, guidance, fps.
  params: Record<string, unknown>;
  aspectRatio: string;
  duration: number;
  seed: number | null;
  batchCount: number;
  referenceAssetId: string | null;
  cinema: CinemaSettings;
}

export const IMAGE_RATIOS = ['1:1', '16:9', '9:16', '4:3', '3:4'] as const;
export const VIDEO_RATIOS = ['16:9', '9:16', '1:1', '4:3', '3:4'] as const;
export const DURATIONS = [5, 10] as const;
export const MAX_BATCH = 8;

const STORAGE_KEY = 'minkai.studio.v1';

const studioSettingsSchema = z.object({
  mode: z.enum(['image', 'video']),
  modelId: z.string(),
  prompt: z.string(),
  negativePrompt: z.string(),
  params: z.record(z.string(), z.unknown()),
  aspectRatio: z.string(),
  duration: z.number(),
  seed: z.number().int().nonnegative().nullable(),
  batchCount: z.number().int().min(1).max(MAX_BATCH),
  referenceAssetId: z.string().nullable(),
  cinema: cinemaSettingsSchema.default({}),
});

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function nearestRatio(width: unknown, height: unknown): string {
  if (typeof width !== 'number' || typeof height !== 'number' || height === 0) return '1:1';
  const target = width / height;
  let best: string = IMAGE_RATIOS[0];
  let bestDelta = Number.POSITIVE_INFINITY;
  for (const ratio of IMAGE_RATIOS) {
    const parts = ratio.split(':').map(Number);
    const w = parts[0] ?? 1;
    const h = parts[1] ?? 1;
    const delta = Math.abs(w / h - target);
    if (delta < bestDelta) {
      bestDelta = delta;
      best = ratio;
    }
  }
  return best;
}

function generatedDefaults(model: ModelInfo): Record<string, unknown> {
  const params: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(model.defaults)) {
    if (!MANAGED_KEYS.includes(key)) params[key] = value;
  }
  return params;
}

export function defaultSettings(model: ModelInfo, mode: StudioMode): StudioSettings {
  const aspect = model.defaults.aspect_ratio;
  const duration = model.defaults.duration;
  return {
    mode,
    modelId: model.id,
    prompt: '',
    negativePrompt: '',
    params: generatedDefaults(model),
    aspectRatio:
      typeof aspect === 'string'
        ? aspect
        : nearestRatio(model.defaults.width, model.defaults.height),
    duration: typeof duration === 'number' ? duration : 5,
    seed: null,
    batchCount: 1,
    referenceAssetId: null,
    cinema: {},
  };
}

export function loadSettings(): StudioSettings | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === null) return null;
    const parsed = studioSettingsSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export function saveSettings(settings: StudioSettings): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Storage may be unavailable (private mode / quota); settings stay in memory.
  }
}

// Rebuild the form from a past job so "reuse settings" restores everything the
// user can edit. Managed keys are re-derived from the stored params.
export function settingsFromJob(job: Job, models: ModelInfo[]): StudioSettings | null {
  return settingsFromRequest(
    {
      modelId: job.modelId,
      capability: job.capability,
      prompt: job.input.prompt,
      negativePrompt: job.input.negativePrompt,
      params: job.input.params,
      inputs: job.input.inputs,
      seed: job.input.seed,
    },
    models,
  );
}

export function settingsFromPreset(preset: Preset, models: ModelInfo[]): StudioSettings | null {
  return settingsFromRequest(preset, models);
}

type RestorableGeneration = {
  modelId: string;
  capability: Preset['capability'];
  prompt: unknown;
  negativePrompt: unknown;
  params: unknown;
  inputs: unknown;
  seed?: unknown;
};

function settingsFromRequest(
  input: RestorableGeneration,
  models: ModelInfo[],
): StudioSettings | null {
  const model = models.find((entry) => entry.id === input.modelId);
  if (!model) return null;
  const mode: StudioMode =
    input.capability === 'text-to-video' || input.capability === 'image-to-video'
      ? 'video'
      : 'image';
  const stored = (
    typeof input.params === 'object' && input.params !== null ? input.params : {}
  ) as Record<string, unknown>;
  const params: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(stored)) {
    if (!MANAGED_KEYS.includes(key)) params[key] = value;
  }
  const fps = typeof stored.fps === 'number' && stored.fps > 0 ? stored.fps : 16;
  const duration =
    typeof stored.duration === 'number'
      ? stored.duration
      : typeof stored.frames === 'number'
        ? Math.round(stored.frames / fps)
        : 5;
  const inputs = Array.isArray(input.inputs) ? input.inputs : [];
  const firstInput = inputs[0];
  return {
    mode,
    modelId: model.id,
    prompt: typeof input.prompt === 'string' ? input.prompt : '',
    negativePrompt: typeof input.negativePrompt === 'string' ? input.negativePrompt : '',
    params,
    aspectRatio:
      typeof stored.aspect_ratio === 'string'
        ? stored.aspect_ratio
        : nearestRatio(stored.width, stored.height),
    duration: clamp(duration, 1, 60),
    seed: typeof input.seed === 'number' ? input.seed : null,
    batchCount: 1,
    referenceAssetId: typeof firstInput === 'string' ? firstInput : null,
    cinema: {},
  };
}
