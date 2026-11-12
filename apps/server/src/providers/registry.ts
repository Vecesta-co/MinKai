import { CATALOG } from '@minkai/catalog';
import {
  MockProvider,
  type Provider,
  type ProviderCredentials,
  type ProviderKind,
  type ProviderModel,
} from '@minkai/providers';
import type { Capability } from '@minkai/shared';
import { AppError } from '../errors.js';

export interface ProviderDefinition {
  id: string;
  displayName: string;
  kind: ProviderKind;
  requiresKey: boolean;
  capabilities: Capability[];
  models: ProviderModel[];
  create(credentials: ProviderCredentials): Provider;
}

// Phase 4 ships mock providers only; the local one serves the catalog's
// text-to-image models so Demo mode runs the real UI path with zero keys.
const localModels: ProviderModel[] = CATALOG.filter(
  (model) => model.provider === 'mock-local' && model.capabilities.includes('text-to-image'),
).map((model) => ({ id: model.id, name: model.name, capability: 'text-to-image' }));

export function mockProviderDefinitions(): ProviderDefinition[] {
  return [
    {
      id: 'mock-hosted',
      displayName: 'Mock Hosted API',
      kind: 'hosted',
      requiresKey: true,
      capabilities: ['text-to-image', 'image-to-image'],
      models: [
        { id: 'mock-image', name: 'Mock Image 1.0', capability: 'text-to-image' },
        { id: 'mock-image-edit', name: 'Mock Image Edit 1.0', capability: 'image-to-image' },
      ],
      create: () =>
        new MockProvider({ id: 'mock-hosted', displayName: 'Mock Hosted API', kind: 'hosted', requireKey: true, latencyMs: 800 }),
    },
    {
      id: 'mock-local',
      displayName: 'Mock Local (ComfyUI-style)',
      kind: 'local',
      requiresKey: false,
      capabilities: ['text-to-image'],
      models: localModels,
      create: () =>
        new MockProvider({
          id: 'mock-local',
          displayName: 'Mock Local (ComfyUI-style)',
          kind: 'local',
          latencyMs: 1200,
          capabilities: ['text-to-image'],
          models: localModels,
        }),
    },
    {
      id: 'mock-llm',
      displayName: 'Mock LLM (OpenAI-compatible)',
      kind: 'llm',
      requiresKey: true,
      capabilities: ['text'],
      models: [{ id: 'mock-chat', name: 'Mock Chat 1.0', capability: 'text' }],
      create: () =>
        new MockProvider({ id: 'mock-llm', displayName: 'Mock LLM (OpenAI-compatible)', kind: 'llm', requireKey: true, latencyMs: 400 }),
    },
  ];
}

export class ProviderRegistry {
  private readonly defs = new Map<string, ProviderDefinition>();

  constructor(definitions: ProviderDefinition[] = mockProviderDefinitions()) {
    for (const def of definitions) this.defs.set(def.id, def);
  }

  list(): ProviderDefinition[] {
    return [...this.defs.values()];
  }

  get(id: string): ProviderDefinition | null {
    return this.defs.get(id) ?? null;
  }

  servesModel(providerId: string, modelId: string): boolean {
    return this.defs.get(providerId)?.models.some((model) => model.id === modelId) ?? false;
  }

  create(id: string, credentials: ProviderCredentials): Provider {
    const def = this.defs.get(id);
    if (!def) throw new AppError(404, 'UNKNOWN_PROVIDER', `Unknown provider: ${id}`);
    return def.create(credentials);
  }
}