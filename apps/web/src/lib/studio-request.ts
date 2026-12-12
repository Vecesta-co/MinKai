import {
  compileCinemaPrompt,
  hasCinemaSettings,
  type Capability,
  type CreateJobBody,
  type ModelInfo,
} from '@minkai/shared';
import { clamp, type StudioMode, type StudioSettings } from './studio-settings';

// Local catalog models carry width/height; hosted models carry aspect_ratio.
export function hasSizeParams(model: ModelInfo): boolean {
  return 'width' in model.defaults && 'height' in model.defaults;
}

export function modelSupportsMode(model: ModelInfo, mode: StudioMode): boolean {
  return mode === 'image'
    ? model.capabilities.includes('text-to-image') || model.capabilities.includes('image-to-image')
    : model.capabilities.includes('text-to-video') || model.capabilities.includes('image-to-video');
}

export function pickCapability(
  model: ModelInfo,
  mode: StudioMode,
  hasReference: boolean,
): Capability {
  const caps = model.capabilities;
  if (mode === 'image') {
    if (hasReference && caps.includes('image-to-image')) return 'image-to-image';
    if (caps.includes('text-to-image')) return 'text-to-image';
  } else {
    if (hasReference && caps.includes('image-to-video')) return 'image-to-video';
    if (caps.includes('text-to-video')) return 'text-to-video';
  }
  return caps[0] ?? (mode === 'image' ? 'text-to-image' : 'text-to-video');
}

export function capabilityNeedsReference(capability: Capability): boolean {
  return capability === 'image-to-image' || capability === 'image-to-video';
}

function round8(value: number): number {
  return Math.round(value / 8) * 8;
}

// Map an aspect ratio to concrete pixel dimensions for local models. Preserve the
// model's native pixel area (from its defaults) so SD 1.5 stays ~512² and FLUX
// ~1024², rounded to a multiple of 8 and clamped to the catalog's per-mode bounds.
export function aspectToSize(
  aspect: string,
  mode: StudioMode,
  defaults?: Record<string, unknown>,
): { width: number; height: number } {
  const parts = aspect.split(':').map(Number);
  const w = parts[0] ?? 1;
  const h = parts[1] ?? 1;
  const ratio = w > 0 && h > 0 ? w / h : 1;
  const maxWidth = mode === 'image' ? 2048 : 1920;
  const maxHeight = mode === 'image' ? 2048 : 1080;
  const area =
    numberOr(defaults?.width, mode === 'image' ? 1024 : 1280) *
    numberOr(defaults?.height, mode === 'image' ? 1024 : 720);
  return {
    width: clamp(round8(Math.sqrt(area * ratio)), 64, maxWidth),
    height: clamp(round8(Math.sqrt(area / ratio)), 64, maxHeight),
  };
}

function numberOr(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

// Fold the dedicated controls (aspect, duration, seed) back into the model's
// native params, then emit one body per batch item. Pure so it is unit-testable.
export function buildJobBodies(settings: StudioSettings, model: ModelInfo): CreateJobBody[] {
  const hasReference = settings.referenceAssetId !== null;
  const capability = pickCapability(model, settings.mode, hasReference);
  const params: Record<string, unknown> = { ...settings.params };

  if (hasSizeParams(model)) {
    const { width, height } = aspectToSize(settings.aspectRatio, settings.mode, model.defaults);
    params.width = width;
    params.height = height;
    if (settings.mode === 'video') {
      const fps = numberOr(params.fps, 16);
      params.frames = clamp(Math.round(settings.duration * fps), 1, 257);
    }
  } else {
    params.aspect_ratio = settings.aspectRatio;
    if (settings.mode === 'video' && 'duration' in model.defaults) {
      params.duration = settings.duration;
    }
  }

  const prompt = hasCinemaSettings(settings.cinema)
    ? compileCinemaPrompt({ prompt: settings.prompt, settings: settings.cinema }, model.id)
    : settings.prompt.trim();
  const negativePrompt = settings.negativePrompt.trim();
  const inputs = hasReference && settings.referenceAssetId ? [settings.referenceAssetId] : [];
  const bodies: CreateJobBody[] = [];
  for (let index = 0; index < settings.batchCount; index += 1) {
    bodies.push({
      providerId: model.provider,
      modelId: model.id,
      capability,
      prompt,
      negativePrompt: negativePrompt.length > 0 ? negativePrompt : undefined,
      params,
      inputs,
      seed: settings.seed === null ? undefined : settings.seed + index,
    });
  }
  return bodies;
}
