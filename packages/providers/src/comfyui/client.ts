import type { ApiPrompt } from '@minkai/workflows';
import { ProviderError } from '../errors.js';
import { requestBytes, requestJson, requestNoContent, type HttpRequestOptions } from '../http.js';
import {
  historySchema,
  objectInfoSchema,
  promptErrorSchema,
  promptResponseSchema,
  systemStatsSchema,
  uploadResponseSchema,
  type FileRef,
  type HistoryEntry,
  type ObjectInfo,
  type SystemStats,
} from './schemas.js';

export const DEFAULT_COMFYUI_URL = 'http://127.0.0.1:8188';

export interface ComfyAuthHeader {
  name: string;
  value: string;
}

export interface ComfyClientOptions {
  baseUrl?: string;
  authHeader?: ComfyAuthHeader;
  timeoutMs?: number;
}

// Turns /prompt's 400 body ({error, node_errors}) into one readable message
// naming each rejected node, instead of the generic "validation failed".
function promptRejection(status: number, json: unknown): ProviderError | undefined {
  const parsed = promptErrorSchema.safeParse(json);
  if (!parsed.success) return undefined;
  const nodes = Object.entries(parsed.data.node_errors ?? {}).map(([id, node]) => {
    const reasons = node.errors
      .map((error) => [error.message, error.details].filter(Boolean).join(': '))
      .join('; ');
    return `node ${id}${node.class_type ? ` (${node.class_type})` : ''}: ${reasons || 'invalid'}`;
  });
  const head = parsed.data.error.message ?? `ComfyUI rejected the workflow (HTTP ${status}).`;
  const message = nodes.length > 0 ? `${head} ${nodes.join(' | ')}` : head;
  return new ProviderError(status >= 500 ? 'provider-down' : 'invalid-input', message, {
    details: parsed.data,
  });
}

// Thin typed wrapper over the ComfyUI server routes. Pure transport: no state,
// no retries; every response is Zod-validated.
export class ComfyClient {
  readonly baseUrl: string;
  private readonly authHeader: ComfyAuthHeader | undefined;
  private readonly timeoutMs: number;

  constructor(options: ComfyClientOptions = {}) {
    this.baseUrl = (options.baseUrl ?? DEFAULT_COMFYUI_URL).replace(/\/+$/, '');
    this.authHeader = options.authHeader;
    this.timeoutMs = options.timeoutMs ?? 30_000;
  }

  headers(): Record<string, string> {
    return this.authHeader ? { [this.authHeader.name.toLowerCase()]: this.authHeader.value } : {};
  }

  wsUrl(clientId: string): string {
    const url = new URL(`${this.baseUrl}/ws`);
    url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
    url.searchParams.set('clientId', clientId);
    return url.toString();
  }

  private opts(
    extra: Omit<HttpRequestOptions, 'headers' | 'timeoutMs' | 'redirect'> = {},
  ): HttpRequestOptions {
    return { ...extra, headers: this.headers(), timeoutMs: this.timeoutMs, redirect: 'error' };
  }

  systemStats(): Promise<SystemStats> {
    return requestJson(
      `${this.baseUrl}/system_stats`,
      (value) => systemStatsSchema.parse(value),
      this.opts(),
    );
  }

  // Without a class this returns every node; with one, `{}` when unknown.
  objectInfo(classType?: string): Promise<ObjectInfo> {
    const path =
      classType === undefined ? '/object_info' : `/object_info/${encodeURIComponent(classType)}`;
    return requestJson(
      `${this.baseUrl}${path}`,
      (value) => objectInfoSchema.parse(value),
      this.opts(),
    );
  }

  async objectInfoFor(classTypes: string[]): Promise<ObjectInfo> {
    const merged: ObjectInfo = {};
    for (const classType of classTypes) Object.assign(merged, await this.objectInfo(classType));
    return merged;
  }

  async uploadImage(data: Uint8Array, filename: string, mimeType: string): Promise<string> {
    const form = new FormData();
    form.append('image', new Blob([new Uint8Array(data)], { type: mimeType }), filename);
    form.append('type', 'input');
    form.append('overwrite', 'true');
    const uploaded = await requestJson(
      `${this.baseUrl}/upload/image`,
      (value) => uploadResponseSchema.parse(value),
      this.opts({ method: 'POST', form }),
    );
    return uploaded.subfolder ? `${uploaded.subfolder}/${uploaded.name}` : uploaded.name;
  }

  async queuePrompt(prompt: ApiPrompt, clientId: string, promptId: string): Promise<string> {
    const response = await requestJson(
      `${this.baseUrl}/prompt`,
      (value) => promptResponseSchema.parse(value),
      this.opts({
        method: 'POST',
        body: { prompt, client_id: clientId, prompt_id: promptId },
        onErrorBody: promptRejection,
      }),
    );
    return response.prompt_id;
  }

  async history(promptId: string): Promise<HistoryEntry | null> {
    const history = await requestJson(
      `${this.baseUrl}/history/${encodeURIComponent(promptId)}`,
      (value) => historySchema.parse(value),
      this.opts(),
    );
    return history[promptId] ?? null;
  }

  view(file: FileRef): Promise<Uint8Array> {
    const query = new URLSearchParams({
      filename: file.filename,
      subfolder: file.subfolder,
      type: file.type,
    });
    return requestBytes(`${this.baseUrl}/view?${query.toString()}`, {
      ...this.opts(),
      timeoutMs: this.timeoutMs * 4,
    });
  }

  interrupt(promptId: string): Promise<void> {
    return requestNoContent(
      `${this.baseUrl}/interrupt`,
      this.opts({ method: 'POST', body: { prompt_id: promptId } }),
    );
  }

  deleteQueued(promptIds: string[]): Promise<void> {
    return requestNoContent(
      `${this.baseUrl}/queue`,
      this.opts({ method: 'POST', body: { delete: promptIds } }),
    );
  }
}
