import { describe, expect, it } from 'vitest';
import {
  defaultsFor,
  paramsSchemaFor,
  requiredNodeClasses,
  TEMPLATES,
  validateTemplate,
} from '../src/index.js';

// Every class the starters use, confirmed in ComfyUI's nodes.py or
// comfy_extras/*.py (read-only reference, see REFERENCES.md).
const CORE_NODES = new Set([
  'CheckpointLoaderSimple',
  'CLIPTextEncode',
  'EmptyLatentImage',
  'KSampler',
  'VAEDecode',
  'VAEEncode',
  'SaveImage',
  'LoadImage',
  'UNETLoader',
  'CLIPLoader',
  'VAELoader',
  'ModelSamplingSD3',
  'Wan22ImageToVideoLatent',
  'SaveWEBM',
]);

// Nodes a starter template may load from a documented custom node pack.
const CUSTOM_NODES = new Set(['SnapRefSimple']);

describe('starter templates', () => {
  it('ships one template per capability', () => {
    expect([...new Set(TEMPLATES.map((template) => template.capability))].sort()).toEqual([
      'image-to-image',
      'image-to-video',
      'text-to-image',
      'text-to-video',
    ]);
  });

  it.each(TEMPLATES.map((template) => [template.id, template] as const))(
    '%s is valid and uses known nodes only',
    (_id, template) => {
      expect(() => validateTemplate(template)).not.toThrow();
      for (const classType of requiredNodeClasses(template))
        expect(CORE_NODES.has(classType) || CUSTOM_NODES.has(classType)).toBe(true);
      expect(template.verification).toBe('unverified');
      expect(template.requirement.minVramGb).toBeGreaterThan(0);
    },
  );

  it.each(TEMPLATES.map((template) => [template.id, template] as const))(
    '%s defaults satisfy its generated params schema',
    (_id, template) => {
      expect(paramsSchemaFor(template).safeParse(defaultsFor(template)).success).toBe(true);
    },
  );

  it('declares every model file the graph loads', () => {
    for (const template of TEMPLATES) {
      for (const file of template.models) {
        expect(template.graph[file.nodeId]?.inputs[file.input]).toBe(file.filename);
      }
    }
  });
});
