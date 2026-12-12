import { parseAppDefinition, type AppDefinition, type AppField } from '@minkai/shared';

interface BuiltinSpec {
  id: string;
  name: string;
  description: string;
  tags: string[];
  prompt: string;
  promptLabel: string;
  params: Record<string, unknown>;
  seed: number;
  width: number;
  height: number;
  video?: boolean;
  hideSeed?: boolean;
}

const detailOptions = [
  { label: 'Quick', value: 4 },
  { label: 'Balanced', value: 8 },
  { label: 'Detailed', value: 12 },
];
const lengthOptions = [
  { label: 'Short', value: 25 },
  { label: 'Standard', value: 49 },
  { label: 'Long', value: 81 },
];

function promptField(spec: BuiltinSpec): AppField {
  return {
    id: 'prompt',
    nodeId: 'prompt',
    path: 'text',
    type: 'textarea',
    label: spec.promptLabel,
    defaultValue: spec.prompt,
    required: true,
    help: 'Edit the description or replace it with your own idea.',
    minLength: 3,
    maxLength: 8000,
  };
}

function detailField(spec: BuiltinSpec): AppField {
  const video = spec.video === true;
  return {
    id: video ? 'length' : 'detail',
    nodeId: 'generate',
    path: video ? 'params.frames' : 'params.steps',
    type: 'select',
    label: video ? 'Clip length' : 'Detail',
    defaultValue: video ? 49 : 8,
    required: true,
    help: video
      ? 'Demo mode renders a representative frame for the selected length.'
      : 'Higher detail takes longer to generate.',
    options: video ? lengthOptions : detailOptions,
  };
}

function seedField(spec: BuiltinSpec): AppField {
  return {
    id: 'seed',
    nodeId: 'generate',
    path: 'seed',
    type: 'seed',
    label: 'Seed',
    defaultValue: spec.seed,
    required: true,
    help: 'Keep the seed to repeat a result, or change it for a new variation.',
    min: 0,
    max: 4_294_967_295,
    step: 1,
  };
}

function builtin(spec: BuiltinSpec): AppDefinition {
  const nodeType = spec.video === true ? 'video' : 'model';
  const modelId = spec.video === true ? 'wan-2.1-t2v-1.3b' : 'sd-1.5';
  return parseAppDefinition({
    version: 1,
    id: spec.id,
    name: spec.name,
    description: spec.description,
    category: spec.video === true ? 'video' : 'image',
    tags: spec.tags,
    fields: [promptField(spec), detailField(spec), ...(spec.hideSeed ? [] : [seedField(spec)])],
    graph: {
      version: 2,
      nodes: [
        { id: 'prompt', type: 'prompt', position: { x: 0, y: 0 }, data: { text: spec.prompt } },
        {
          id: 'generate',
          type: nodeType,
          position: { x: 260, y: 0 },
          data: {
            modelId,
            params: { ...spec.params, width: spec.width, height: spec.height },
            seed: spec.seed,
          },
        },
        { id: 'output', type: 'output', position: { x: 520, y: 0 }, data: {} },
      ],
      edges: [
        {
          id: 'prompt-to-generate',
          source: 'prompt',
          sourcePort: 'text',
          target: 'generate',
          targetPort: 'prompt',
        },
        {
          id: 'generate-to-output',
          source: 'generate',
          sourcePort: spec.video === true ? 'video' : 'result',
          target: 'output',
          targetPort: spec.video === true ? 'video' : 'image',
        },
      ],
    },
  });
}

export const BUILTIN_APPS: readonly AppDefinition[] = [
  builtin({
    id: 'cinematic-shot',
    name: 'Cinematic Shot',
    description: 'Stage an original film-like scene with deliberate light, texture, and framing.',
    tags: ['cinematic', 'scene', 'demo'],
    prompt:
      'A lone traveler pauses beneath a rain-darkened railway arch at blue hour, warm practical light, mist, anamorphic framing, restrained film grain',
    promptLabel: 'Scene',
    params: { steps: 8, guidance: 7.5 },
    seed: 1107,
    width: 768,
    height: 432,
  }),
  builtin({
    id: 'product-photo',
    name: 'Product Photo',
    description: 'Present an everyday object as a tactile studio image with clean negative space.',
    tags: ['product', 'studio', 'demo'],
    prompt:
      'A matte cobalt wireless speaker on a pale stone plinth, softbox lighting, crisp material texture, subtle shadow, minimal warm-gray studio backdrop, premium editorial product photograph',
    promptLabel: 'Product and setting',
    params: { steps: 8, guidance: 7 },
    seed: 2209,
    width: 640,
    height: 640,
  }),
  builtin({
    id: 'portrait-studio',
    name: 'Portrait Studio',
    description:
      'Create an expressive portrait with soft light, natural texture, and a simple backdrop.',
    tags: ['portrait', 'lighting', 'demo'],
    prompt:
      'An expressive ceramic artist in a sunlit workshop, charcoal linen apron, gentle side light, natural skin texture, muted sage backdrop, thoughtful candid portrait, medium-format photographic look',
    promptLabel: 'Portrait description',
    params: { steps: 12, guidance: 7 },
    seed: 3313,
    width: 640,
    height: 800,
    hideSeed: true,
  }),
  builtin({
    id: 'motion-study',
    name: 'Motion Study',
    description:
      'Explore a short camera-movement concept. Demo mode returns a representative frame rather than a playable clip.',
    tags: ['motion', 'camera', 'demo'],
    prompt:
      'A paper boat drifts across a shallow puddle after rain, low tracking camera, soft overcast light, reflected amber leaves, gentle realistic motion, cinematic wide frame',
    promptLabel: 'Motion scene',
    params: { frames: 49, fps: 16 },
    seed: 4421,
    width: 832,
    height: 480,
    video: true,
  }),
  builtin({
    id: 'storyboard-panels',
    name: 'Storyboard Panels',
    description: 'Plan a readable four-shot sequence in one original storyboard sheet.',
    tags: ['storyboard', 'planning', 'demo'],
    prompt:
      'A four-panel storyboard for a quiet discovery: empty greenhouse, muddy footprints, a glowing seed jar, a hopeful character smiling; consistent character design, clean ink linework, restrained watercolor, clear panel gutters, wide landscape sheet',
    promptLabel: 'Story beat',
    params: { steps: 12, guidance: 7.5 },
    seed: 5527,
    width: 1024,
    height: 576,
  }),
  builtin({
    id: 'style-remix',
    name: 'Style Remix',
    description: 'Reimagine a familiar subject through a different original visual language.',
    tags: ['style', 'variation', 'demo'],
    prompt:
      'A quiet corner bookstore imagined as a layered paper-cut diorama, warm reading lamp, tiny spiral staircase, burgundy and cream palette, tactile cut edges, soft depth shadows, whimsical editorial illustration',
    promptLabel: 'Subject and style',
    params: { steps: 8, guidance: 7.5 },
    seed: 6631,
    width: 768,
    height: 768,
  }),
  builtin({
    id: 'cover-concept',
    name: 'Cover Concept',
    description: 'Explore bold focal artwork with calm space for an original title or headline.',
    tags: ['cover', 'poster', 'demo'],
    prompt:
      'An original speculative-fiction cover concept: a small observatory on a midnight salt flat, immense ringed moon, deep indigo sky, copper accents, strong central silhouette, generous dark negative space near the top for a title, premium screen-printed texture',
    promptLabel: 'Cover idea',
    params: { steps: 12, guidance: 7 },
    seed: 7741,
    width: 768,
    height: 1024,
  }),
];
