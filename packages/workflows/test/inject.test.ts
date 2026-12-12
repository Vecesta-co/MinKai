import { describe, expect, it } from 'vitest';
import {
  getTemplate,
  injectParams,
  MAX_SEED,
  validateTemplate,
  WorkflowError,
  type WorkflowTemplate,
} from '../src/index.js';

function t2i(): WorkflowTemplate {
  const template = getTemplate('comfyui-sd15-t2i');
  if (!template) throw new Error('missing starter template');
  return template;
}

function codeOf(fn: () => unknown): string {
  try {
    fn();
  } catch (error) {
    if (error instanceof WorkflowError) return error.code;
    throw error;
  }
  throw new Error('expected a WorkflowError');
}

describe('injectParams', () => {
  it('writes valid values into the target node inputs without mutating the template', () => {
    const template = t2i();
    const before = JSON.stringify(template.graph);
    const { graph, seed } = injectParams(template, {
      prompt: 'a lighthouse at dusk',
      negativePrompt: 'blurry',
      width: 640,
      height: 768,
      steps: 30,
      guidance: 6.5,
      seed: 42,
    });
    expect(graph['2']?.inputs.text).toBe('a lighthouse at dusk');
    expect(graph['3']?.inputs.text).toBe('blurry');
    expect(graph['4']?.inputs).toMatchObject({ width: 640, height: 768 });
    expect(graph['5']?.inputs).toMatchObject({ steps: 30, cfg: 6.5, seed: 42 });
    expect(graph['5']?.inputs.model).toEqual(['1', 0]);
    expect(seed).toBe(42);
    expect(JSON.stringify(template.graph)).toBe(before);
  });

  it('keeps graph defaults for omitted optional params', () => {
    const { graph } = injectParams(t2i(), { prompt: 'x', seed: 1 });
    expect(graph['4']?.inputs).toMatchObject({ width: 512, height: 512 });
    expect(graph['5']?.inputs.steps).toBe(20);
  });

  it('randomizes the seed when none is given, using the injected source', () => {
    const { graph, seed } = injectParams(t2i(), { prompt: 'x' }, { random: () => 0.5 });
    expect(seed).toBe(Math.floor(0.5 * MAX_SEED));
    expect(graph['5']?.inputs.seed).toBe(seed);
    const other = injectParams(t2i(), { prompt: 'x' }, { random: () => 0.25 });
    expect(other.seed).not.toBe(seed);
  });

  it('rejects an unknown field', () => {
    expect(codeOf(() => injectParams(t2i(), { prompt: 'x', sampler: 'euler' }))).toBe(
      'unknown-param',
    );
  });

  it('rejects a wrong type', () => {
    expect(codeOf(() => injectParams(t2i(), { prompt: 'x', steps: '20' }))).toBe('wrong-type');
    expect(codeOf(() => injectParams(t2i(), { prompt: 'x', width: 512.5 }))).toBe('wrong-type');
    expect(codeOf(() => injectParams(t2i(), { prompt: 42 }))).toBe('wrong-type');
  });

  it('rejects values out of range', () => {
    expect(codeOf(() => injectParams(t2i(), { prompt: 'x', steps: 0 }))).toBe('out-of-range');
    expect(codeOf(() => injectParams(t2i(), { prompt: 'x', width: 4096 }))).toBe('out-of-range');
    expect(codeOf(() => injectParams(t2i(), { prompt: 'x', width: 515 }))).toBe('out-of-range');
    expect(codeOf(() => injectParams(t2i(), { prompt: 'x', seed: -1 }))).toBe('out-of-range');
    expect(codeOf(() => injectParams(t2i(), { prompt: 'x'.repeat(8001) }))).toBe('out-of-range');
  });

  it('requires required params such as the prompt and reference image', () => {
    expect(codeOf(() => injectParams(t2i(), {}))).toBe('missing-param');
    const i2i = getTemplate('comfyui-sd15-i2i');
    if (!i2i) throw new Error('missing starter template');
    expect(codeOf(() => injectParams(i2i, { prompt: 'x' }))).toBe('missing-param');
    expect(
      injectParams(i2i, { prompt: 'x', image: 'minkai_ref.png' }).graph['4']?.inputs.image,
    ).toBe('minkai_ref.png');
  });

  it('refuses image names that could escape the ComfyUI input folder', () => {
    const i2i = getTemplate('comfyui-sd15-i2i');
    if (!i2i) throw new Error('missing starter template');
    expect(codeOf(() => injectParams(i2i, { prompt: 'x', image: '../secret.png' }))).toBe(
      'wrong-type',
    );
    expect(codeOf(() => injectParams(i2i, { prompt: 'x', image: 'sub/ref.png' }))).toBe(
      'wrong-type',
    );
  });
});

describe('validateTemplate', () => {
  it('fails hard when a param targets an unknown node', () => {
    const template = t2i();
    const broken = {
      ...template,
      params: [
        ...template.params,
        { name: 'clipSkip', nodeId: '99', input: 'x', type: 'int' as const },
      ],
    };
    expect(codeOf(() => validateTemplate(broken))).toBe('unknown-node');
  });

  it('fails hard when a param targets an unknown input', () => {
    const template = t2i();
    const broken = {
      ...template,
      params: [
        ...template.params,
        { name: 'clipSkip', nodeId: '5', input: 'clip_skip', type: 'int' as const },
      ],
    };
    expect(codeOf(() => validateTemplate(broken))).toBe('unknown-input');
  });

  it('refuses to inject into a linked input', () => {
    const template = t2i();
    const broken = {
      ...template,
      params: [
        ...template.params,
        { name: 'model', nodeId: '5', input: 'model', type: 'string' as const },
      ],
    };
    expect(codeOf(() => validateTemplate(broken))).toBe('invalid-template');
  });

  it('fails when a model file points at an unknown input', () => {
    const template = t2i();
    const broken = {
      ...template,
      models: [{ nodeId: '1', input: 'vae_name', folder: 'vae', filename: 'x.safetensors' }],
    };
    expect(codeOf(() => validateTemplate(broken))).toBe('unknown-input');
  });
});
