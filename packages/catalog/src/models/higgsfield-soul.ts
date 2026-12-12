import { higgsfieldImageParamsSchema } from '../params.js';
import type { CatalogModel } from '../types.js';

export const model: CatalogModel = {
  id: 'soul-styles',
  name: 'Higgsfield Soul',
  provider: 'higgsfield',
  capabilities: ['text-to-image'],
  paramsSchema: higgsfieldImageParamsSchema,
  defaults: { aspect_ratio: '1:1' },
};
