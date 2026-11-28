import { ProviderError } from './errors.js';

export const DEFAULT_TIMEOUT_MS = 30_000;

export interface HttpRequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  headers?: Record<string, string>;
  body?: unknown;
  // Multipart bodies let fetch set the boundary header itself.
  form?: FormData;
  // Requests default to 'error' so a redirect cannot bounce credentials or
  // bytes to a host the SSRF guard never checked.
  redirect?: 'follow' | 'error' | 'manual';
  timeoutMs?: number;
  signal?: AbortSignal;
  // Lets an adapter turn a provider-specific error body into a richer error.
  onErrorBody?: (status: number, json: unknown) => ProviderError | undefined;
}

function requestBody(opts: HttpRequestOptions): {
  headers?: Record<string, string>;
  body?: string | FormData;
} {
  if (opts.form !== undefined) return { headers: opts.headers, body: opts.form };
  if (opts.body === undefined) return { headers: opts.headers };
  return {
    headers: { 'content-type': 'application/json', ...opts.headers },
    body: JSON.stringify(opts.body),
  };
}

interface RawResponse {
  status: number;
  ok: boolean;
  text: string;
}

// One place turns transport failures into the taxonomy so every adapter retries
// and cancels identically. Timeout and external cancel are distinguished by who
// aborted the controller.
async function requestRaw(url: string, opts: HttpRequestOptions): Promise<RawResponse> {
  const timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  const onExternalAbort = (): void => controller.abort();
  if (opts.signal) {
    if (opts.signal.aborted) controller.abort();
    else opts.signal.addEventListener('abort', onExternalAbort, { once: true });
  }
  try {
    const res = await fetch(url, {
      method: opts.method ?? 'GET',
      ...requestBody(opts),
      redirect: opts.redirect ?? 'error',
      signal: controller.signal,
    });
    return { status: res.status, ok: res.ok, text: await res.text() };
  } catch (cause) {
    if (opts.signal?.aborted)
      throw new ProviderError('canceled', 'Generation canceled.', { cause });
    if (timedOut)
      throw new ProviderError('timeout', `Provider did not respond within ${timeoutMs} ms.`, {
        cause,
      });
    throw new ProviderError('provider-down', 'Could not reach the provider.', { cause });
  } finally {
    clearTimeout(timer);
    opts.signal?.removeEventListener('abort', onExternalAbort);
  }
}

function safeJson(text: string): unknown {
  if (text.length === 0) return undefined;
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

function providerMessage(json: unknown, status: number): string {
  if (json !== null && typeof json === 'object') {
    const record = json as Record<string, unknown>;
    for (const key of ['message', 'error', 'detail']) {
      const value = record[key];
      if (typeof value === 'string' && value.length > 0) return value;
      if (value !== null && typeof value === 'object') {
        const nested = (value as Record<string, unknown>).message;
        if (typeof nested === 'string' && nested.length > 0) return nested;
      }
    }
  }
  return `Provider request failed (HTTP ${status}).`;
}

export function httpError(status: number, json: unknown): ProviderError {
  const message = providerMessage(json, status);
  if (status === 401 || status === 403) return new ProviderError('auth', message);
  if (status === 429) return new ProviderError('rate-limit', message);
  if (status === 400 || status === 404 || status === 422)
    return new ProviderError('invalid-input', message);
  return new ProviderError('provider-down', message);
}

// Parses a successful JSON body with a caller-supplied guard (Zod). A malformed
// or schema-invalid body is a provider fault, not a caller fault.
export async function requestJson<T>(
  url: string,
  parse: (value: unknown) => T,
  opts: HttpRequestOptions = {},
): Promise<T> {
  const raw = await requestRaw(url, opts);
  const json = safeJson(raw.text);
  if (!raw.ok) throw opts.onErrorBody?.(raw.status, json) ?? httpError(raw.status, json);
  if (json === undefined) {
    throw new ProviderError(
      'provider-down',
      `Provider returned malformed JSON (HTTP ${raw.status}).`,
    );
  }
  try {
    return parse(json);
  } catch (cause) {
    throw new ProviderError(
      'provider-down',
      'Provider response did not match the expected shape.',
      { cause },
    );
  }
}

// Cancel endpoints answer 200/204 with an empty body; only the status matters.
export async function requestNoContent(url: string, opts: HttpRequestOptions = {}): Promise<void> {
  const raw = await requestRaw(url, opts);
  if (!raw.ok) throw httpError(raw.status, safeJson(raw.text));
}

// Signed-storage uploads send raw bytes, not JSON, and carry their own auth in
// the URL signature, so no provider header is attached.
export async function uploadBytes(
  url: string,
  data: Uint8Array,
  contentType: string,
  opts: { timeoutMs?: number; signal?: AbortSignal } = {},
): Promise<void> {
  const timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  const onExternalAbort = (): void => controller.abort();
  if (opts.signal) {
    if (opts.signal.aborted) controller.abort();
    else opts.signal.addEventListener('abort', onExternalAbort, { once: true });
  }
  try {
    const res = await fetch(url, {
      method: 'PUT',
      headers: { 'content-type': contentType },
      body: data,
      redirect: 'error',
      signal: controller.signal,
    });
    if (!res.ok) throw httpError(res.status, safeJson(await res.text()));
  } catch (cause) {
    if (cause instanceof ProviderError) throw cause;
    if (opts.signal?.aborted)
      throw new ProviderError('canceled', 'Generation canceled.', { cause });
    if (timedOut)
      throw new ProviderError('timeout', `Upload did not complete within ${timeoutMs} ms.`, {
        cause,
      });
    throw new ProviderError('provider-down', 'Could not upload the reference image.', { cause });
  } finally {
    clearTimeout(timer);
    opts.signal?.removeEventListener('abort', onExternalAbort);
  }
}

export async function requestBytes(
  url: string,
  opts: HttpRequestOptions = {},
): Promise<Uint8Array> {
  const timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  const onExternalAbort = (): void => controller.abort();
  if (opts.signal) {
    if (opts.signal.aborted) controller.abort();
    else opts.signal.addEventListener('abort', onExternalAbort, { once: true });
  }
  try {
    const res = await fetch(url, {
      method: opts.method ?? 'GET',
      headers: opts.headers,
      redirect: opts.redirect ?? 'error',
      signal: controller.signal,
    });
    if (!res.ok) throw httpError(res.status, safeJson(await res.text()));
    return new Uint8Array(await res.arrayBuffer());
  } catch (cause) {
    if (cause instanceof ProviderError) throw cause;
    if (opts.signal?.aborted)
      throw new ProviderError('canceled', 'Generation canceled.', { cause });
    if (timedOut)
      throw new ProviderError('timeout', `Provider did not respond within ${timeoutMs} ms.`, {
        cause,
      });
    throw new ProviderError('provider-down', 'Could not download the generated asset.', { cause });
  } finally {
    clearTimeout(timer);
    opts.signal?.removeEventListener('abort', onExternalAbort);
  }
}
