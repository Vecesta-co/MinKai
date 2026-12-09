import type { NodeType } from '@minkai/shared';

export const NODE_LABELS: Record<NodeType, string> = {
  prompt: 'Prompt',
  'image-input': 'Image Input',
  model: 'Model',
  enhance: 'Enhance',
  upscale: 'Upscale',
  video: 'Video',
  preview: 'Preview',
  output: 'Output',
};

export const NODE_HINTS: Record<NodeType, string> = {
  prompt: 'Text prompt',
  'image-input': 'Source image',
  model: 'Generation model',
  enhance: 'Rewrite text',
  upscale: 'Upscale an image',
  video: 'Animate an image',
  preview: 'Preview a result',
  output: 'Collect a final result',
};
