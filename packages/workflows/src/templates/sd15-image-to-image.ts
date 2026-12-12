import graph from './sd15-image-to-image.json' with { type: 'json' };
import { workflowTemplateSchema, type WorkflowTemplate } from '../schema.js';
import {
  imageInputParam,
  promptParams,
  samplerParams,
  SD15_CHECKPOINT,
  SD15_REQUIREMENT,
} from './common.js';

export const template: WorkflowTemplate = workflowTemplateSchema.parse({
  id: 'comfyui-sd15-i2i',
  name: 'SD 1.5 Image to Image (ComfyUI)',
  description: 'Restyle a reference image with a Stable Diffusion 1.5 checkpoint on your ComfyUI.',
  capability: 'image-to-image',
  graph,
  params: [
    ...promptParams('2', '3'),
    ...samplerParams('6', 150, 30),
    imageInputParam('4'),
    {
      name: 'denoise',
      nodeId: '6',
      input: 'denoise',
      type: 'float',
      label: 'Denoise strength',
      min: 0,
      max: 1,
    },
  ],
  models: [{ nodeId: '1', input: 'ckpt_name', ...SD15_CHECKPOINT }],
  outputs: [{ nodeId: '8', kind: 'image' }],
  requirement: SD15_REQUIREMENT,
  verification: 'unverified',
});
