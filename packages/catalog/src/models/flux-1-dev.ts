import { imageParamsSchema } from '../params.js';
import type { CatalogModel } from '../types.js';

export const model: CatalogModel = {
  id: 'flux-1-dev',
  name: 'FLUX.1 dev',
  provider: 'mock-local',
  capabilities: ['text-to-image'],
  paramsSchema: imageParamsSchema,
  defaults: { width: 1024, height: 1024, steps: 28, guidance: 3.5 },
  requirement: { minVramGb: 12, recommendedVramGb: 24, minRamGb: 32, diskGb: 24 },
};
