import { falImageParamsSchema } from '../params.js';
import type { CatalogModel } from '../types.js';

export const model: CatalogModel = {
  id: 'fal-ai/flux/schnell',
  name: 'FLUX.1 [schnell] (fal.ai)',
  provider: 'fal',
  capabilities: ['text-to-image'],
  paramsSchema: falImageParamsSchema,
  defaults: { aspect_ratio: '1:1', enable_safety_checker: true },
};
