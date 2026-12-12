import type { AssetKind, Capability } from '@minkai/shared';
import type { ProviderErrorCode, ProviderErrorInfo } from './errors.js';

export type ProviderKind = 'hosted' | 'local' | 'llm';

export interface ProviderCredentials {
  apiKey?: string;
  baseUrl?: string;
}

// The server resolves stored assets into bytes before calling an adapter, so
// adapters never touch the disk or the asset store.
export interface AssetRef {
  assetId: string;
  kind: AssetKind;
  mimeType: string;
  data: Uint8Array;
}

export interface GenerationRequest {
  capability: Capability;
  modelId: string;
  prompt: string;
  negativePrompt?: string;
  params: Record<string, unknown>;
  inputs: AssetRef[];
  seed?: number;
}

export interface GeneratedAsset {
  kind: AssetKind;
  mimeType: string;
  data: Uint8Array;
  width?: number;
  height?: number;
  durationMs?: number;
}

export interface GenerationCost {
  amount: number;
  currency: string;
}

export interface GenerationResult {
  assets: GeneratedAsset[];
  metadata: Record<string, unknown>;
  cost?: GenerationCost;
}

export interface ProviderModel {
  id: string;
  name: string;
  capability: Capability;
}

export interface ProviderJobRef {
  providerId: string;
  jobId: string;
}

export type ProviderPollResult =
  | { status: 'queued' | 'running'; progress: number }
  | { status: 'succeeded'; result: GenerationResult }
  | { status: 'failed'; error: ProviderErrorInfo }
  | { status: 'canceled' };

export type ProviderStreamEvent =
  | { type: 'progress'; progress: number }
  | { type: 'succeeded'; result: GenerationResult }
  | { type: 'failed'; error: ProviderErrorInfo }
  | { type: 'canceled' };

export interface Provider {
  readonly id: string;
  readonly displayName: string;
  readonly kind: ProviderKind;
  capabilities(): Capability[];
  listModels(): Promise<ProviderModel[]>;
  // Resolves when credentials are accepted; throws ProviderError('auth') otherwise.
  validateCredentials(credentials: ProviderCredentials): Promise<void>;
  submit(request: GenerationRequest): Promise<ProviderJobRef>;
  poll(ref: ProviderJobRef): Promise<ProviderPollResult>;
  cancel(ref: ProviderJobRef): Promise<void>;
  stream?(ref: ProviderJobRef): AsyncIterable<ProviderStreamEvent>;
  // Releases long-lived resources (sockets) when the instance is replaced.
  dispose?(): void;
}

export type { ProviderErrorCode, ProviderErrorInfo };
