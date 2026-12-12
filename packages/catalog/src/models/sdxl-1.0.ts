import { imageParamsSchema } from '../params.js';
import type { CatalogModel } from '../types.js';

export const model: CatalogModel = {
  id: 'sdxl-1.0',
  name: 'Stable Diffusion XL 1.0',
  provider: 'mock-local',
  capabilities: ['text-to-image'],
  paramsSchema: imageParamsSchema,
  defaults: { width: 1024, height: 1024, steps: 25, guidance: 7.5 },
  requirement: { minVramGb: 8, recommendedVramGb: 12, minRamGb: 16, diskGb: 12 },
};
