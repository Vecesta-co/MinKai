import { imageParamsSchema } from '../params.js';
import type { CatalogModel } from '../types.js';

export const model: CatalogModel = {
  id: 'flux-1-schnell',
  name: 'FLUX.1 schnell (fp8)',
  provider: 'mock-local',
  capabilities: ['text-to-image'],
  paramsSchema: imageParamsSchema,
  defaults: { width: 1024, height: 1024, steps: 4, guidance: 0 },
  requirement: { minVramGb: 8, recommendedVramGb: 12, minRamGb: 16, diskGb: 16 },
};
