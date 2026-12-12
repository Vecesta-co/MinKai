import { describe, expect, it } from 'vitest';
import {
  applyAppValues,
  parseAppFile,
  presetSchema,
  serializeApp,
  serializePresetFile,
  parsePresetFileText,
  type ModelInfo,
} from '@minkai/shared';
import { AppPublishError, buildStudioApp } from '../src/lib/publish-app';
import { buildJobBodies } from '../src/lib/studio-request';
import { buildPresetDraft } from '../src/lib/studio-preset';
import { defaultSettings, settingsFromPreset } from '../src/lib/studio-settings';

const imageModel: ModelInfo = {
  id: 'sd-1.5',
  name: 'Stable Diffusion 1.5',
  provider: 'mock-local',
  capabilities: ['text-to-image'],
  params: {
    type: 'object',
    properties: {
      steps: { type: 'integer', minimum: 1, maximum: 50 },
      guidance: { type: 'number', minimum: 1, maximum: 20 },
      sampler: { type: 'string', enum: ['euler', 'dpm'] },
      refine: { type: 'boolean' },
    },
  },
  defaults: { width: 512, height: 512, steps: 20, guidance: 7.5, sampler: 'euler', refine: false },
  requirement: null,
};

function imageSettings() {
  return {
    ...defaultSettings(imageModel, 'image'),
    prompt: 'A lighthouse in a storm',
    negativePrompt: 'blurry, cluttered',
    seed: 42,
    params: { steps: 24, guidance: 8, sampler: 'dpm', refine: true },
    cinema: {
      shotType: 'wide' as const,
      lens: 'telephoto' as const,
      focalLength: 85,
      lighting: 'golden-hour' as const,
    },
  };
}

describe('Studio publishing', () => {
  it('builds a portable App with generated fields and an identical file round trip', () => {
    const settings = imageSettings();
    const app = buildStudioApp({
      id: 'storm-app',
      name: 'Storm Study',
      description: 'An original lighthouse study.',
      settings,
      model: imageModel,
      exposedKeys: ['steps', 'guidance', 'sampler', 'refine'],
    });
    expect(app.category).toBe('image');
    expect(app.graph.nodes.find((node) => node.id === 'generate')?.data.params).toMatchObject({
      steps: 24,
      width: 512,
      height: 512,
    });
    expect(app.graph.nodes.find((node) => node.id === 'prompt')?.data.text).toContain(
      'Cinematic direction:',
    );
    expect(app.fields.find((field) => field.id === 'param-steps')).toMatchObject({
      label: 'Steps',
      defaultValue: 24,
      min: 1,
      max: 50,
      step: 1,
      help: 'Set the steps used by this App.',
    });
    expect(app.fields.find((field) => field.id === 'param-sampler')?.options).toEqual([
      { label: 'euler', value: 'euler' },
      { label: 'dpm', value: 'dpm' },
    ]);
    const instantiated = applyAppValues(app, { scene: 'A lantern in the rain', 'param-steps': 12 });
    expect(instantiated.nodes.find((node) => node.id === 'prompt')?.data.text).toBe(
      'A lantern in the rain',
    );
    expect(instantiated.nodes.find((node) => node.id === 'generate')?.data.params).toMatchObject({
      steps: 12,
    });
    expect(parseAppFile(serializeApp(app))).toEqual(app);
  });

  it('uses the video output port for video Studio configurations', () => {
    const model: ModelInfo = {
      ...imageModel,
      id: 'wan-demo',
      capabilities: ['text-to-video'],
      defaults: { width: 1280, height: 720, duration: 5, fps: 16 },
    };
    const settings = { ...defaultSettings(model, 'video'), prompt: 'Waves under moonlight' };
    const app = buildStudioApp({
      id: 'motion-app',
      name: 'Motion',
      description: '',
      settings,
      model,
      exposedKeys: [],
    });
    expect(app.category).toBe('video');
    expect(app.graph.edges).toContainEqual({
      id: 'generate-to-output',
      source: 'generate',
      sourcePort: 'video',
      target: 'output',
      targetPort: 'video',
    });
  });

  it('rejects reference-backed publishing instead of creating a non-portable App', () => {
    const settings = { ...imageSettings(), referenceAssetId: 'local-only' };
    expect(() =>
      buildStudioApp({
        name: 'Portrait',
        description: '',
        settings,
        model: imageModel,
        exposedKeys: [],
      }),
    ).toThrow(AppPublishError);
  });
});

describe('Studio presets and cinema', () => {
  it('compiles cinema controls into the effective generation prompt', () => {
    const [body] = buildJobBodies(imageSettings(), imageModel);
    expect(body?.prompt).toContain('wide cinematic composition');
    expect(body?.prompt).toContain('85mm');
    expect(body?.negativePrompt).toBe('blurry, cluttered');
    expect(body?.seed).toBe(42);
  });

  it('round-trips a complete preset including its seed and restores Studio settings', () => {
    const draft = buildPresetDraft(imageSettings(), imageModel, 'Storm Look', [
      ' Cinematic ',
      'cinematic',
      'Storm',
    ]);
    const preset = presetSchema.parse({
      ...draft,
      id: 'storm-look',
      createdAt: '2026-11-27T10:00:00.000Z',
      updatedAt: '2026-11-27T10:00:00.000Z',
    });
    expect(preset.tags).toEqual(['cinematic', 'storm']);
    expect(preset.prompt).toContain('Cinematic direction:');
    const restored = settingsFromPreset(
      parsePresetFileText(serializePresetFile([preset])).presets[0]!,
      [imageModel],
    );
    expect(restored).toMatchObject({
      modelId: 'sd-1.5',
      seed: 42,
      negativePrompt: 'blurry, cluttered',
      params: { steps: 24, guidance: 8, sampler: 'dpm', refine: true },
      cinema: {},
    });
  });
});
