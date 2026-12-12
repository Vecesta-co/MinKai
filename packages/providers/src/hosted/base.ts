import type { Capability, AssetKind } from '@minkai/shared';
import { ProviderError } from '../errors.js';
import { requestBytes, type HttpRequestOptions } from '../http.js';
import type {
  GeneratedAsset,
  GenerationRequest,
  Provider,
  ProviderCredentials,
  ProviderJobRef,
  ProviderModel,
  ProviderPollResult,
} from '../types.js';

export interface HostedOptions {
  baseUrl?: string;
  timeoutMs?: number;
}

// Shared plumbing for REST hosted adapters: credential guard, auth header,
// timeouts, and turning result URLs into stored bytes. Subclasses own the
// provider-specific submit/poll/cancel paths.
export abstract class HostedProvider implements Provider {
  readonly kind = 'hosted' as const;
  protected readonly apiKey: string;
  protected readonly baseUrl: string;
  protected readonly timeoutMs: number;

  constructor(
    readonly id: string,
    readonly displayName: string,
    credentials: ProviderCredentials,
    defaultBaseUrl: string,
    options: HostedOptions = {},
  ) {
    this.apiKey = credentials.apiKey ?? '';
    this.baseUrl = (credentials.baseUrl ?? options.baseUrl ?? defaultBaseUrl).replace(/\/$/, '');
    this.timeoutMs = options.timeoutMs ?? 30_000;
  }

  abstract capabilities(): Capability[];
  abstract listModels(): Promise<ProviderModel[]>;
  abstract submit(request: GenerationRequest): Promise<ProviderJobRef>;
  abstract poll(ref: ProviderJobRef): Promise<ProviderPollResult>;
  abstract cancel(ref: ProviderJobRef): Promise<void>;

  protected abstract authValue(): string;

  protected headers(): Record<string, string> {
    return { authorization: this.authValue() };
  }

  protected httpOptions(extra: Omit<HttpRequestOptions, 'timeoutMs'> = {}): HttpRequestOptions {
    return {
      ...extra,
      headers: { ...this.headers(), ...extra.headers },
      timeoutMs: this.timeoutMs,
    };
  }

  protected requireKey(): string {
    if (this.apiKey.trim() === '') {
      throw new ProviderError('auth', `No API key configured for ${this.displayName}.`);
    }
    return this.apiKey;
  }

  // Format-only acceptance keeps "test connection" network-free and deterministic;
  // real acceptance is exercised by submit and by the optional live suite.
  async validateCredentials(credentials: ProviderCredentials): Promise<void> {
    const key = (credentials.apiKey ?? this.apiKey).trim();
    if (key === '')
      throw new ProviderError('auth', `No API key configured for ${this.displayName}.`);
    this.validateFormat(key);
  }

  protected validateFormat(_key: string): void {}

  protected async downloadAssets(
    kind: AssetKind,
    items: { url: string; width?: number; height?: number; durationMs?: number }[],
  ): Promise<GeneratedAsset[]> {
    const assets: GeneratedAsset[] = [];
    for (const item of items) {
      const data = await requestBytes(item.url, { timeoutMs: this.timeoutMs });
      assets.push({
        kind,
        mimeType: mimeFromUrl(item.url, kind),
        data,
        width: item.width,
        height: item.height,
        durationMs: item.durationMs,
      });
    }
    return assets;
  }
}

export function mimeFromUrl(url: string, kind: AssetKind): string {
  const path = url.split('?')[0]?.toLowerCase() ?? '';
  if (path.endsWith('.mp4') || path.endsWith('.webm')) return 'video/mp4';
  if (path.endsWith('.jpg') || path.endsWith('.jpeg')) return 'image/jpeg';
  if (path.endsWith('.webp')) return 'image/webp';
  if (path.endsWith('.png')) return 'image/png';
  return kind === 'video' ? 'video/mp4' : 'image/png';
}
