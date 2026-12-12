import graph from './wan22-text-to-video.json' with { type: 'json' };
import { workflowTemplateSchema, type WorkflowTemplate } from '../schema.js';
import {
  promptParams,
  samplerParams,
  wan22Models,
  wan22VideoParams,
  WAN22_REQUIREMENT,
} from './common.js';

export const template: WorkflowTemplate = workflowTemplateSchema.parse({
  id: 'comfyui-wan22-t2v',
  name: 'Wan 2.2 TI2V 5B Text to Video (ComfyUI)',
  description: 'Text to video with the Wan 2.2 TI2V 5B model on your ComfyUI.',
  capability: 'text-to-video',
  graph,
  params: [
    ...promptParams('5', '6'),
    ...samplerParams('8', 100, 20),
    ...wan22VideoParams('7', '10'),
  ],
  models: wan22Models('1', '2', '3'),
  outputs: [{ nodeId: '10', kind: 'video' }],
  requirement: WAN22_REQUIREMENT,
  verification: 'unverified',
});
