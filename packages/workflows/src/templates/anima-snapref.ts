import graph from './anima-snapref.json' with { type: 'json' };
import { workflowTemplateSchema, type WorkflowTemplate } from '../schema.js';
import { promptParams } from './common.js';

// Anima Base v1 loads as split files (diffusion model + text encoder + VAE) and
// SnapRef is a custom node, not LoraLoader: this is the official text-to-image
// graph with the SnapRef node between the diffusion model and the sampler.
export const ANIMA_SNAPREF_TEMPLATE_ID = 'anima-snapref-local';

// Prompt style from the official Anima workflow and SnapRef guide: Danbooru
// tags plus natural language, lowercase, spaces instead of underscores.
export const ANIMA_PROMPT_PREFIX = 'masterpiece, best quality, score_7, safe, ';

export const ANIMA_NEGATIVE_PROMPT =
  'worst quality, low quality, score_1, score_2, score_3, artist name';

// The node that turns the base model into the reference adapter and the file it
// loads. Both are needed by preflight and by the text-only bypass.
export const ANIMA_SNAPREF_NODE = '10';
export const ANIMA_SNAPREF_ADAPTER = 'snapref_v3.safetensors';

export const template: WorkflowTemplate = workflowTemplateSchema.parse({
  id: ANIMA_SNAPREF_TEMPLATE_ID,
  name: 'Anima Base v1 + SnapRef (non-commercial)',
  description:
    'Anime text to image on your ComfyUI with Anima Base v1, plus optional SnapRef character reference from a single picture. Anima and SnapRef weights are user-supplied and non-commercial; MinKai never bundles or downloads them.',
  capability: 'text-to-image',
  graph,
  params: [
    ...promptParams('6', '7'),
    {
      name: 'seed',
      nodeId: '5',
      input: 'seed',
      type: 'seed',
      label: 'Seed',
    },
    {
      name: 'steps',
      nodeId: '5',
      input: 'steps',
      type: 'int',
      label: 'Steps',
      min: 1,
      max: 150,
    },
    {
      name: 'cfg',
      nodeId: '5',
      input: 'cfg',
      type: 'float',
      label: 'CFG',
      min: 0,
      max: 30,
    },
    {
      name: 'sampler',
      nodeId: '5',
      input: 'sampler_name',
      type: 'enum',
      label: 'Sampler',
      options: ['er_sde', 'euler', 'euler_ancestral', 'dpmpp_2m', 'dpmpp_2m_sde', 'dpmpp_3m_sde'],
    },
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
    {
      // Optional: without a reference the provider bypasses the SnapRef node and
      // the sampler reads the base model directly.
      name: 'image',
      nodeId: ANIMA_SNAPREF_NODE,
      input: 'reference',
      type: 'image',
      label: 'Reference image',
      required: false,
    },
  ],
  models: [
    {
      nodeId: '1',
      input: 'unet_name',
      folder: 'diffusion_models',
      filename: 'anima-base-v1.0.safetensors',
      source: 'https://huggingface.co/circlestone-labs/Anima',
    },
    {
      nodeId: '2',
      input: 'clip_name',
      folder: 'text_encoders',
      filename: 'qwen_3_06b_base.safetensors',
    },
    {
      nodeId: '3',
      input: 'vae_name',
      folder: 'vae',
      filename: 'qwen_image_vae.safetensors',
    },
    {
      nodeId: ANIMA_SNAPREF_NODE,
      input: 'adapter',
      folder: 'loras',
      filename: ANIMA_SNAPREF_ADAPTER,
      source: 'https://huggingface.co/0ppxnhximxr/snapref-v3',
    },
  ],
  outputs: [{ nodeId: '9', kind: 'image' }],
  // MinKai estimate for the four user-supplied files (4.2 + 1.2 + VAE + 0.76 GB)
  // with SnapRef's cached reference K/V on top.
  requirement: { minVramGb: 8, recommendedVramGb: 12, minRamGb: 16, diskGb: 6.5 },
  verification: 'unverified',
});
