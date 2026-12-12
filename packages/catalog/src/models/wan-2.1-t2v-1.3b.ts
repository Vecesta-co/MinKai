import { videoParamsSchema } from '../params.js';
import type { CatalogModel } from '../types.js';

export const model: CatalogModel = {
  id: 'wan-2.1-t2v-1.3b',
  name: 'Wan 2.1 T2V 1.3B',
  provider: 'mock-local',
  capabilities: ['text-to-video'],
  paramsSchema: videoParamsSchema,
  defaults: { width: 832, height: 480, frames: 81, fps: 16 },
  requirement: { minVramGb: 8, recommendedVramGb: 12, minRamGb: 16, diskGb: 16 },
};
