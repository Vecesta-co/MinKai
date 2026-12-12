import graph from './wan22-image-to-video.json' with { type: 'json' };
import { workflowTemplateSchema, type WorkflowTemplate } from '../schema.js';
import {
  imageInputParam,
  promptParams,
  samplerParams,
  wan22Models,
  wan22VideoParams,
  WAN22_REQUIREMENT,
} from './common.js';

export const template: WorkflowTemplate = workflowTemplateSchema.parse({
  id: 'comfyui-wan22-i2v',
  name: 'Wan 2.2 TI2V 5B Image to Video (ComfyUI)',
  description: 'Animate a start image with the Wan 2.2 TI2V 5B model on your ComfyUI.',
  capability: 'image-to-video',
  graph,
  params: [
    ...promptParams('5', '6'),
    ...samplerParams('9', 100, 20),
    ...wan22VideoParams('8', '11'),
    imageInputParam('7'),
  ],
  models: wan22Models('1', '2', '3'),
  outputs: [{ nodeId: '11', kind: 'video' }],
  requirement: WAN22_REQUIREMENT,
  verification: 'unverified',
});
