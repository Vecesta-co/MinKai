import { validateTemplate } from '../inject.js';
import type { WorkflowTemplate } from '../schema.js';
import { template as sd15ImageToImage } from './sd15-image-to-image.js';
import { template as sd15TextToImage } from './sd15-text-to-image.js';
import { template as wan22ImageToVideo } from './wan22-image-to-video.js';
import { template as wan22TextToVideo } from './wan22-text-to-video.js';

export const TEMPLATES: readonly WorkflowTemplate[] = [
  sd15TextToImage,
  sd15ImageToImage,
  wan22TextToVideo,
  wan22ImageToVideo,
];

// A broken params map is a build bug, so it fails at import time.
for (const template of TEMPLATES) validateTemplate(template);

export function getTemplate(id: string): WorkflowTemplate | null {
  return TEMPLATES.find((template) => template.id === id) ?? null;
}
