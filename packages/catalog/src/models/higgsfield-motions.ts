import { higgsfieldVideoParamsSchema } from '../params.js';
import type { CatalogModel } from '../types.js';

export const model: CatalogModel = {
  id: 'motions',
  name: 'Higgsfield Motion',
  provider: 'higgsfield',
  capabilities: ['image-to-video'],
  paramsSchema: higgsfieldVideoParamsSchema,
  defaults: { aspect_ratio: '16:9' },
};
