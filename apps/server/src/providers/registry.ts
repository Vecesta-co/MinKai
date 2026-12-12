import { CATALOG } from '@minkai/catalog';
import {
  ComfyUIProvider,
  DEFAULT_COMFYUI_URL,
  DEFAULT_LLM_BASE_URL,
  FalProvider,
  HiggsfieldProvider,
  MockProvider,
  OpenAICompatibleProvider,
  ReplicateProvider,
  type Provider,
  type ProviderCredentials,
  type ProviderKind,
  type ProviderModel,
} from '@minkai/providers';
import type { Capability, ProviderSettings, ProviderVerification } from '@minkai/shared';
import { AppError } from '../errors.js';

export interface ProviderDefinition {
  id: string;
  displayName: string;
  kind: ProviderKind;
  requiresKey: boolean;
  capabilities: Capability[];
  models: ProviderModel[];
  verification?: ProviderVerification;
  create(credentials: ProviderCredentials, settings?: ProviderSettings): Provider;
}

// The catalog is the single source of model ids/params; a provider's served
// models are the catalog entries that name it. Each hosted model has one
// primary capability.
function catalogModels(providerId: string): ProviderModel[] {
  return CATALOG.filter((model) => model.provider === providerId).map((model) => ({
    id: model.id,
    name: model.name,
    capability: model.capabilities[0] ?? 'text-to-image',
  }));
}

const localModels: ProviderModel[] = CATALOG.filter((model) => model.provider === 'mock-local').map(
  (model) => ({
    id: model.id,
    name: model.name,
    capability: model.capabilities[0] ?? 'text-to-image',
  }),
);
const localCapabilities = [...new Set(localModels.map((model) => model.capability))];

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
      verification: 'mock',
      create: () =>
        new MockProvider({
          id: 'mock-hosted',
          displayName: 'Mock Hosted API',
          kind: 'hosted',
          requireKey: true,
          latencyMs: 800,
        }),
    },
    {
      id: 'mock-local',
      displayName: 'Mock Local (ComfyUI-style)',
      kind: 'local',
      requiresKey: false,
      capabilities: localCapabilities,
      models: localModels,
      verification: 'mock',
      create: () =>
        new MockProvider({
          id: 'mock-local',
          displayName: 'Mock Local (ComfyUI-style)',
          kind: 'local',
          latencyMs: 1200,
          capabilities: localCapabilities,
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
      verification: 'mock',
      create: () =>
        new MockProvider({
          id: 'mock-llm',
          displayName: 'Mock LLM (OpenAI-compatible)',
          kind: 'llm',
          requireKey: true,
          latencyMs: 400,
        }),
    },
  ];
}

// Real hosted adapters. They pass the mocked HTTP contract suite but have not
// been run against the live APIs, so they are surfaced as "contract" verified.
export function hostedProviderDefinitions(): ProviderDefinition[] {
  return [
    {
      id: 'fal',
      displayName: 'fal.ai',
      kind: 'hosted',
      requiresKey: true,
      capabilities: ['text-to-image'],
      models: catalogModels('fal'),
      verification: 'contract',
      create: (credentials) => new FalProvider(credentials),
    },
    {
      id: 'replicate',
      displayName: 'Replicate',
      kind: 'hosted',
      requiresKey: true,
      capabilities: ['text-to-image', 'image-to-image', 'text-to-video', 'image-to-video'],
      models: catalogModels('replicate'),
      verification: 'contract',
      create: (credentials) => new ReplicateProvider(credentials),
    },
    {
      id: 'higgsfield',
      displayName: 'Higgsfield',
      kind: 'hosted',
      requiresKey: true,
      capabilities: ['text-to-image', 'image-to-video'],
      models: catalogModels('higgsfield'),
      verification: 'contract',
      create: (credentials) => new HiggsfieldProvider(credentials),
    },
  ];
}

// The user's own ComfyUI over HTTP/WebSocket (ADR-002). Auth is optional: when
// an auth header name is set, its VALUE is the secret kept in the vault.
export function localProviderDefinitions(): ProviderDefinition[] {
  const models = catalogModels('comfyui');
  return [
    {
      id: 'comfyui',
      displayName: 'ComfyUI (local)',
      kind: 'local',
      requiresKey: false,
      capabilities: [...new Set(models.map((model) => model.capability))],
      models,
      verification: 'contract',
      create: (credentials, settings) =>
        new ComfyUIProvider({
          baseUrl: settings?.baseUrl ?? DEFAULT_COMFYUI_URL,
          authHeader:
            settings?.authHeaderName && credentials.apiKey
              ? { name: settings.authHeaderName, value: credentials.apiKey }
              : undefined,
        }),
    },
  ];
}

// Any OpenAI-compatible endpoint (Ollama, LM Studio, vLLM, hosted). Models are
// discovered from the endpoint, so the static list is empty; enhancement is a
// direct route, never a queued job.
export function llmProviderDefinitions(): ProviderDefinition[] {
  return [
    {
      id: 'openai-compatible',
      displayName: 'OpenAI-compatible LLM',
      kind: 'llm',
      requiresKey: false,
      capabilities: ['text'],
      models: [],
      verification: 'contract',
      create: (credentials, settings) =>
        new OpenAICompatibleProvider({
          baseUrl: settings?.baseUrl ?? DEFAULT_LLM_BASE_URL,
          apiKey: credentials.apiKey,
          model: settings?.model,
        }),
    },
  ];
}

export function defaultProviderDefinitions(): ProviderDefinition[] {
  return [
    ...mockProviderDefinitions(),
    ...hostedProviderDefinitions(),
    ...localProviderDefinitions(),
    ...llmProviderDefinitions(),
  ];
}

export class ProviderRegistry {
  private readonly defs = new Map<string, ProviderDefinition>();

  constructor(definitions: ProviderDefinition[] = defaultProviderDefinitions()) {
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

  create(id: string, credentials: ProviderCredentials, settings?: ProviderSettings): Provider {
    const def = this.defs.get(id);
    if (!def) throw new AppError(404, 'UNKNOWN_PROVIDER', `Unknown provider: ${id}`);
    return def.create(credentials, settings);
  }
}
