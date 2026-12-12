import { imageParamsSchema } from '../params.js';
import type { CatalogModel } from '../types.js';

export const model: CatalogModel = {
  id: 'sd-1.5',
  name: 'Stable Diffusion 1.5',
  provider: 'mock-local',
  capabilities: ['text-to-image'],
  paramsSchema: imageParamsSchema,
  defaults: { width: 512, height: 512, steps: 20, guidance: 7.5 },
  // MinKai estimate for typical local inference (fp16), not a vendor spec.
  requirement: { minVramGb: 4, recommendedVramGb: 6, minRamGb: 8, diskGb: 8 },
};
