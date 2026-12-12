import { replicateVideoParamsSchema } from '../params.js';
import type { CatalogModel } from '../types.js';

export const model: CatalogModel = {
  id: 'bytedance/seedance-1-pro',
  name: 'Seedance 1.0 Pro (Replicate)',
  provider: 'replicate',
  capabilities: ['text-to-video'],
  paramsSchema: replicateVideoParamsSchema,
  defaults: { aspect_ratio: '16:9', resolution: '720p', duration: 5 },
};
