import { describe, expect, it } from 'vitest';
import { ComfyUIProvider, OpenAICompatibleProvider } from '@minkai/providers';
import { AppError } from '../src/errors.js';
import {
  hostedProviderDefinitions,
  llmProviderDefinitions,
  localProviderDefinitions,
  mockProviderDefinitions,
  ProviderRegistry,
} from '../src/providers/registry.js';

describe('ProviderRegistry', () => {
  it('registers the three mock providers with distinct kinds', () => {
    const registry = new ProviderRegistry(mockProviderDefinitions());
    const ids = registry.list().map((def) => def.id);
    expect(ids).toEqual(['mock-hosted', 'mock-local', 'mock-llm']);
    expect(registry.list().map((def) => def.kind)).toEqual(['hosted', 'local', 'llm']);
  });

  it('the default registry adds the hosted adapters, all key-required and contract-verified', () => {
    const registry = new ProviderRegistry();
    expect(registry.list().map((def) => def.id)).toEqual([
      'mock-hosted',
      'mock-local',
      'mock-llm',
      'fal',
      'replicate',
      'higgsfield',
      'comfyui',
      'openai-compatible',
    ]);
    for (const def of hostedProviderDefinitions()) {
      expect(def.requiresKey).toBe(true);
      expect(def.kind).toBe('hosted');
      expect(def.verification).toBe('contract');
      expect(def.models.length).toBeGreaterThan(0);
    }
    expect(registry.servesModel('fal', 'fal-ai/flux/schnell')).toBe(true);
    expect(registry.servesModel('replicate', 'bytedance/seedance-1-pro')).toBe(true);
    expect(registry.servesModel('higgsfield', 'soul-styles')).toBe(true);
  });

  it('flags which providers require a key', () => {
    const registry = new ProviderRegistry();
    expect(registry.get('mock-hosted')?.requiresKey).toBe(true);
    expect(registry.get('mock-local')?.requiresKey).toBe(false);
    expect(registry.get('mock-llm')?.requiresKey).toBe(true);
  });

  it('the local provider serves the catalog image models', () => {
    const registry = new ProviderRegistry();
    expect(registry.servesModel('mock-local', 'sd-1.5')).toBe(true);
    expect(registry.servesModel('mock-local', 'sdxl-1.0')).toBe(true);
    expect(registry.servesModel('mock-local', 'no-such-model')).toBe(false);
    expect(registry.servesModel('mock-hosted', 'sd-1.5')).toBe(false);
  });

  it('creates a working provider instance', async () => {
    const registry = new ProviderRegistry();
    const provider = registry.create('mock-local', {});
    expect(provider.id).toBe('mock-local');
    const models = await provider.listModels();
    expect(models.length).toBeGreaterThan(0);
  });

  it('throws for an unknown provider', () => {
    const registry = new ProviderRegistry();
    expect(() => registry.create('nope', {})).toThrow(AppError);
    expect(registry.get('nope')).toBeNull();
  });

  it('accepts custom definitions for tests', () => {
    const registry = new ProviderRegistry(mockProviderDefinitions().slice(0, 1));
    expect(registry.list()).toHaveLength(1);
  });
});

describe('local and LLM provider definitions', () => {
  it('registers ComfyUI as a keyless local provider serving the catalog templates', () => {
    const [comfy] = localProviderDefinitions();
    expect(comfy?.id).toBe('comfyui');
    expect(comfy?.kind).toBe('local');
    expect(comfy?.requiresKey).toBe(false);
    expect(comfy?.verification).toBe('contract');
    const registry = new ProviderRegistry();
    for (const modelId of [
      'comfyui-sd15-t2i',
      'comfyui-sd15-i2i',
      'comfyui-wan22-t2v',
      'comfyui-wan22-i2v',
    ]) {
      expect(registry.servesModel('comfyui', modelId)).toBe(true);
    }
    expect(comfy?.capabilities).toEqual(
      expect.arrayContaining([
        'text-to-image',
        'image-to-image',
        'text-to-video',
        'image-to-video',
      ]),
    );
  });

  it('builds ComfyUI with the stored base URL and optional auth header', () => {
    const registry = new ProviderRegistry();
    const plain = registry.create('comfyui', {});
    expect(plain.id).toBe('comfyui');
    const configured = registry.create(
      'comfyui',
      { apiKey: 'header-secret' },
      {
        baseUrl: 'http://127.0.0.1:9999',
        authHeaderName: 'Authorization',
      },
    );
    expect(configured).toBeInstanceOf(ComfyUIProvider);
    const comfy = configured as ComfyUIProvider;
    expect(comfy.client.baseUrl).toBe('http://127.0.0.1:9999');
    expect(comfy.client.headers()).toEqual({ authorization: 'header-secret' });
    comfy.dispose();
    plain.dispose?.();
  });

  it('registers the OpenAI-compatible LLM as a keyless text provider with discovered models', () => {
    const [llm] = llmProviderDefinitions();
    expect(llm?.id).toBe('openai-compatible');
    expect(llm?.kind).toBe('llm');
    expect(llm?.requiresKey).toBe(false);
    expect(llm?.capabilities).toEqual(['text']);
    expect(llm?.models).toEqual([]);
    const provider = new ProviderRegistry().create(
      'openai-compatible',
      { apiKey: 'sk-x' },
      {
        baseUrl: 'http://localhost:1234/v1',
        model: 'llama3.2',
      },
    );
    expect(provider).toBeInstanceOf(OpenAICompatibleProvider);
    expect((provider as OpenAICompatibleProvider).client.baseUrl).toBe('http://localhost:1234/v1');
  });
});
