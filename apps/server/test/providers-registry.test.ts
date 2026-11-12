import { describe, expect, it } from 'vitest';
import { AppError } from '../src/errors.js';
import { mockProviderDefinitions, ProviderRegistry } from '../src/providers/registry.js';

describe('ProviderRegistry', () => {
  it('registers the three mock providers with distinct kinds', () => {
    const registry = new ProviderRegistry();
    const ids = registry.list().map((def) => def.id);
    expect(ids).toEqual(['mock-hosted', 'mock-local', 'mock-llm']);
    expect(registry.list().map((def) => def.kind)).toEqual(['hosted', 'local', 'llm']);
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