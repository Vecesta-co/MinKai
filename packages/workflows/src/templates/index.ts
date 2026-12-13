import { validateTemplate } from '../inject.js';
import type { WorkflowTemplate } from '../schema.js';
import { template as animaSnapref } from './anima-snapref.js';
import { template as sd15ImageToImage } from './sd15-image-to-image.js';
import { template as sd15TextToImage } from './sd15-text-to-image.js';
import { template as wan22ImageToVideo } from './wan22-image-to-video.js';
import { template as wan22TextToVideo } from './wan22-text-to-video.js';

export {
  ANIMA_NEGATIVE_PROMPT,
  ANIMA_PROMPT_PREFIX,
  ANIMA_SNAPREF_ADAPTER,
  ANIMA_SNAPREF_NODE,
  ANIMA_SNAPREF_TEMPLATE_ID,
} from './anima-snapref.js';

export const TEMPLATES: readonly WorkflowTemplate[] = [
  animaSnapref,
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
