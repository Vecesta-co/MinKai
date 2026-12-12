import {
  appDefinitionSchema,
  type AppDefinition,
  type AppField,
  type ModelInfo,
} from '@minkai/shared';
import { describeParams, humanize, type ParamField } from './param-schema';
import { buildJobBodies } from './studio-request';
import type { StudioSettings } from './studio-settings';

export interface PublishStudioInput {
  name: string;
  description: string;
  settings: StudioSettings;
  model: ModelInfo;
  exposedKeys: string[];
  id?: string;
}

export class AppPublishError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AppPublishError';
  }
}

function slug(value: string): string {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'studio-app'
  );
}

function appField(key: string, field: ParamField, value: unknown): AppField | null {
  if (value === undefined) return null;
  const id = `param-${key.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
  const base = {
    id,
    nodeId: 'generate',
    path: `params.${key}`,
    label: humanize(key),
    defaultValue: value,
    required: true,
    help: `Set the ${humanize(key).toLowerCase()} used by this App.`,
  };
  if (field.kind === 'enum') {
    return { ...base, type: 'select', options: field.options };
  }
  if (field.kind === 'integer' || field.kind === 'number') {
    return { ...base, type: 'number', min: field.min, max: field.max, step: field.step };
  }
  if (field.kind === 'boolean') return { ...base, type: 'boolean' };
  return { ...base, type: 'text', maxLength: 500 };
}

export function buildStudioApp(input: PublishStudioInput): AppDefinition {
  if (input.settings.referenceAssetId !== null) {
    throw new AppPublishError(
      'Remove the reference image before publishing a portable App. Reference files are not bundled in App files.',
    );
  }
  const body = buildJobBodies(input.settings, input.model)[0];
  if (!body) throw new AppPublishError('This Studio configuration cannot be published.');
  const isVideo = input.settings.mode === 'video';
  const generateType = isVideo ? 'video' : 'model';
  const outputPort = isVideo ? 'video' : 'result';
  const fields: AppField[] = [
    {
      id: 'scene',
      nodeId: 'prompt',
      path: 'text',
      type: 'textarea',
      label: 'Scene',
      defaultValue: body.prompt,
      required: true,
      minLength: 1,
      maxLength: 8_000,
      help: 'Describe the subject, setting and action you want.',
    },
  ];
  if (body.negativePrompt) {
    fields.push({
      id: 'negative-prompt',
      nodeId: 'generate',
      path: 'negativePrompt',
      type: 'textarea',
      label: 'Avoid',
      defaultValue: body.negativePrompt,
      required: false,
      maxLength: 8_000,
      help: 'Optional details the model should avoid.',
    });
  }
  if (body.seed !== undefined) {
    fields.push({
      id: 'seed',
      nodeId: 'generate',
      path: 'seed',
      type: 'seed',
      label: 'Seed',
      defaultValue: body.seed,
      required: false,
      min: 0,
      max: 4_294_967_295,
      help: 'Use the same seed to reproduce a similar result.',
    });
  }
  const available = new Map(
    describeParams(input.model.params, []).map((field) => [field.key, field]),
  );
  for (const key of new Set(input.exposedKeys)) {
    const field = available.get(key);
    if (!field) continue;
    const exposed = appField(key, field, body.params[key]);
    if (exposed) fields.push(exposed);
  }
  return appDefinitionSchema.parse({
    version: 1,
    id: input.id ?? `${slug(input.name)}-${globalThis.crypto.randomUUID().slice(0, 8)}`,
    name: input.name,
    description: input.description,
    category: isVideo ? 'video' : 'image',
    tags: ['studio'],
    graph: {
      version: 2,
      nodes: [
        { id: 'prompt', type: 'prompt', position: { x: 0, y: 0 }, data: { text: body.prompt } },
        {
          id: 'generate',
          type: generateType,
          position: { x: 260, y: 0 },
          data: {
            modelId: body.modelId,
            params: body.params,
            negativePrompt: body.negativePrompt ?? '',
            ...(body.seed === undefined ? {} : { seed: body.seed }),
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
          sourcePort: outputPort,
          target: 'output',
          targetPort: isVideo ? 'video' : 'image',
        },
      ],
    },
    fields,
  });
}
