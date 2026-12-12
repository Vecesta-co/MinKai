import { falImageParamsSchema } from '../params.js';
import type { CatalogModel } from '../types.js';

export const model: CatalogModel = {
  id: 'fal-ai/flux/dev',
  name: 'FLUX.1 [dev] (fal.ai)',
  provider: 'fal',
  capabilities: ['text-to-image'],
  paramsSchema: falImageParamsSchema,
  defaults: { aspect_ratio: '1:1', enable_safety_checker: true },
};
