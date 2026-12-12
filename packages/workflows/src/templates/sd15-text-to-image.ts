import graph from './sd15-text-to-image.json' with { type: 'json' };
import { workflowTemplateSchema, type WorkflowTemplate } from '../schema.js';
import { promptParams, samplerParams, SD15_CHECKPOINT, SD15_REQUIREMENT } from './common.js';

export const template: WorkflowTemplate = workflowTemplateSchema.parse({
  id: 'comfyui-sd15-t2i',
  name: 'SD 1.5 (ComfyUI)',
  description: 'Text to image with a Stable Diffusion 1.5 checkpoint on your ComfyUI.',
  capability: 'text-to-image',
  graph,
  params: [
    ...promptParams('2', '3'),
    ...samplerParams('5', 150, 30),
    {
      name: 'width',
      nodeId: '4',
      input: 'width',
      type: 'int',
      label: 'Width',
      min: 64,
      max: 2048,
      multipleOf: 8,
    },
    {
      name: 'height',
      nodeId: '4',
      input: 'height',
      type: 'int',
      label: 'Height',
      min: 64,
      max: 2048,
      multipleOf: 8,
    },
  ],
  models: [{ nodeId: '1', input: 'ckpt_name', ...SD15_CHECKPOINT }],
  outputs: [{ nodeId: '7', kind: 'image' }],
  requirement: SD15_REQUIREMENT,
  verification: 'unverified',
});
