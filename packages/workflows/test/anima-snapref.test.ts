import { describe, expect, it } from 'vitest';
import {
  ANIMA_NEGATIVE_PROMPT,
  ANIMA_PROMPT_PREFIX,
  ANIMA_SNAPREF_ADAPTER,
  ANIMA_SNAPREF_TEMPLATE_ID,
  defaultsFor,
  getTemplate,
  injectParams,
  paramsSchemaFor,
  requiredNodeClasses,
  type WorkflowTemplate,
} from '../src/index.js';

function loadTemplate(): WorkflowTemplate {
  const found = getTemplate(ANIMA_SNAPREF_TEMPLATE_ID);
  if (!found) throw new Error('Anima template is not registered');
  return found;
}

const template = loadTemplate();

const SAMPLER_NODE = '5';
const POSITIVE_NODE = '6';
const NEGATIVE_NODE = '7';
const LATENT_NODE = '4';
const SNAPREF_NODE = '10';
const SAVE_NODE = '9';

function classTypes(): Record<string, string> {
  return Object.fromEntries(
    Object.entries(template.graph).map(([id, node]) => [id, node.class_type]),
  );
}

describe('Anima + SnapRef template', () => {
  it('uses the official ComfyUI class types and node wiring', () => {
    expect(classTypes()).toEqual({
      '1': 'UNETLoader',
      '2': 'CLIPLoader',
      '3': 'VAELoader',
      '4': 'EmptyLatentImage',
      '5': 'KSampler',
      '6': 'CLIPTextEncode',
      '7': 'CLIPTextEncode',
      '8': 'VAEDecode',
      '9': 'SaveImage',
      '10': 'SnapRefSimple',
    });
    expect(requiredNodeClasses(template)).toEqual([
      'CLIPLoader',
      'CLIPTextEncode',
      'EmptyLatentImage',
      'KSampler',
      'SaveImage',
      'SnapRefSimple',
      'UNETLoader',
      'VAEDecode',
      'VAELoader',
    ]);
  });

  it('loads the three split files through their loaders', () => {
    expect(template.graph['1']?.inputs).toMatchObject({
      unet_name: 'anima-base-v1.0.safetensors',
      weight_dtype: 'default',
    });
    expect(template.graph['2']?.inputs).toMatchObject({
      clip_name: 'qwen_3_06b_base.safetensors',
      type: 'stable_diffusion',
    });
    expect(template.graph['3']?.inputs).toMatchObject({
      vae_name: 'qwen_image_vae.safetensors',
    });
    expect(template.models.map((file) => [file.folder, file.filename])).toEqual([
      ['diffusion_models', 'anima-base-v1.0.safetensors'],
      ['text_encoders', 'qwen_3_06b_base.safetensors'],
      ['vae', 'qwen_image_vae.safetensors'],
      ['loras', ANIMA_SNAPREF_ADAPTER],
    ]);
  });

  it('wires SnapRef between the diffusion model and the sampler', () => {
    expect(template.graph[SNAPREF_NODE]?.inputs).toMatchObject({
      model: ['1', 0],
      clip: ['2', 0],
      vae: ['3', 0],
      adapter: 'snapref_v3.safetensors',
      mode: 'Character & Style',
    });
    expect(template.graph[SAMPLER_NODE]?.inputs).toMatchObject({
      model: [SNAPREF_NODE, 0],
      positive: [POSITIVE_NODE, 0],
      negative: [NEGATIVE_NODE, 0],
      latent_image: [LATENT_NODE, 0],
      steps: 30,
      cfg: 4,
      sampler_name: 'er_sde',
      scheduler: 'simple',
      denoise: 1,
    });
    expect(template.graph[SAVE_NODE]?.inputs.images).toEqual(['8', 0]);
  });

  it('carries the Anima prompts and settings as defaults', () => {
    expect(template.graph[POSITIVE_NODE]?.inputs.text).toBe(ANIMA_PROMPT_PREFIX);
    expect(template.graph[NEGATIVE_NODE]?.inputs.text).toBe(ANIMA_NEGATIVE_PROMPT);
    expect(defaultsFor(template)).toEqual({
      steps: 30,
      cfg: 4,
      sampler: 'er_sde',
      width: 1024,
      height: 1024,
    });
    expect(paramsSchemaFor(template).safeParse(defaultsFor(template)).success).toBe(true);
  });

  it('injects every Anima generation setting at the right node input', () => {
    const { graph, seed } = injectParams(
      template,
      {
        prompt: '1girl, red coat, city street at night',
        negativePrompt: 'blurry',
        seed: 42,
        steps: 28,
        cfg: 4.5,
        sampler: 'euler',
        width: 1344,
        height: 768,
        image: 'minkai-reference.png',
      },
      { random: () => 0 },
    );
    expect(seed).toBe(42);
    expect(graph[SAMPLER_NODE]?.inputs).toMatchObject({
      seed: 42,
      steps: 28,
      cfg: 4.5,
      sampler_name: 'euler',
    });
    expect(graph[LATENT_NODE]?.inputs).toMatchObject({ width: 1344, height: 768 });
    expect(graph[POSITIVE_NODE]?.inputs.text).toBe('1girl, red coat, city street at night');
    expect(graph[NEGATIVE_NODE]?.inputs.text).toBe('blurry');
    expect(graph[SNAPREF_NODE]?.inputs).toMatchObject({ reference: 'minkai-reference.png' });
  });

  it('leaves the reference untouched when the optional image is absent', () => {
    const { graph } = injectParams(
      template,
      { prompt: '1girl, red coat', seed: 1 },
      { random: () => 0 },
    );
    expect(graph[SNAPREF_NODE]?.inputs.reference).toBe('none');
  });
});
