import { replicateImageParamsSchema } from '../params.js';
import type { CatalogModel } from '../types.js';

export const model: CatalogModel = {
  id: 'black-forest-labs/flux-schnell',
  name: 'FLUX.1 [schnell] (Replicate)',
  provider: 'replicate',
  capabilities: ['text-to-image'],
  paramsSchema: replicateImageParamsSchema,
  defaults: { aspect_ratio: '1:1', output_quality: 80 },
};
