import { normalizePresetTags, type CreatePresetBody, type ModelInfo } from '@minkai/shared';
import { buildJobBodies } from './studio-request';
import type { StudioSettings } from './studio-settings';

export function buildPresetDraft(
  settings: StudioSettings,
  model: ModelInfo,
  name: string,
  tags: string[],
): CreatePresetBody {
  const body = buildJobBodies(settings, model)[0];
  if (!body) throw new Error('This Studio configuration cannot be saved.');
  return {
    name: name.trim(),
    prompt: body.prompt,
    negativePrompt: body.negativePrompt ?? '',
    providerId: body.providerId,
    modelId: body.modelId,
    capability: body.capability,
    params: body.params,
    inputs: body.inputs,
    seed: body.seed,
    tags: normalizePresetTags(tags),
    favorite: false,
  };
}
