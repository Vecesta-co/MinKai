import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { ProviderError } from '../src/errors.js';
import {
  httpError,
  requestBytes,
  requestJson,
  requestNoContent,
  uploadBytes,
} from '../src/http.js';

const fetchMock = vi.fn<typeof fetch>();

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

function waitForAbort(signal: AbortSignal | null | undefined): Promise<Response> {
  if (signal?.aborted) return Promise.reject(new DOMException('Aborted', 'AbortError'));
  return new Promise((_resolve, reject) => {
    signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), {
      once: true,
    });
  });
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('requestJson', () => {
  it('sends a JSON request and validates the response', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ id: 'job-1' }));
    const result = await requestJson(
      'https://provider.test/jobs',
      (value) => z.object({ id: z.string() }).parse(value),
      {
        method: 'POST',
        body: { prompt: 'harbor' },
      },
    );

    expect(result).toEqual({ id: 'job-1' });
    const options = fetchMock.mock.calls[0]?.[1];
    expect(options?.method).toBe('POST');
    expect(options?.body).toBe('{"prompt":"harbor"}');
    expect(options?.headers).toMatchObject({ 'content-type': 'application/json' });
  });

  it('passes FormData through without replacing its content type', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ ok: true }));
    const form = new FormData();
    form.append('file', new Blob(['png']), 'reference.png');

    await requestJson('https://provider.test/upload', (value) => value, { method: 'POST', form });

    const options = fetchMock.mock.calls[0]?.[1];
    expect(options?.body).toBe(form);
    expect(options?.headers).toBeUndefined();
  });

  it('rejects empty and malformed success bodies', async () => {
    fetchMock.mockResolvedValueOnce(new Response('', { status: 200 }));
    await expect(requestJson('https://provider.test/jobs', (value) => value)).rejects.toMatchObject(
      {
        code: 'provider-down',
        message: expect.stringContaining('malformed JSON'),
      },
    );

    fetchMock.mockResolvedValueOnce(new Response('not-json', { status: 200 }));
    await expect(requestJson('https://provider.test/jobs', (value) => value)).rejects.toMatchObject(
      { code: 'provider-down' },
    );
  });

  it('rejects a response that does not match the expected shape', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ id: 42 }));
    await expect(
      requestJson('https://provider.test/jobs', (value) =>
        z.object({ id: z.string() }).parse(value),
      ),
    ).rejects.toMatchObject({
      code: 'provider-down',
      message: 'Provider response did not match the expected shape.',
    });
  });

  it('surfaces a retryable rate-limit response', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ message: 'try again later' }, 429));
    await expect(requestJson('https://provider.test/jobs', (value) => value)).rejects.toMatchObject(
      {
        code: 'rate-limit',
        message: 'try again later',
        retryable: true,
      },
    );
  });

  it('prefers an adapter-specific error when provided', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ message: 'quota exceeded' }, 429));
    await expect(
      requestJson('https://provider.test/jobs', (value) => value, {
        onErrorBody: () => new ProviderError('rate-limit', 'adapter error'),
      }),
    ).rejects.toThrow('adapter error');
  });

  it('distinguishes external cancellation from timeout', async () => {
    const controller = new AbortController();
    fetchMock.mockImplementation((_input, init) => waitForAbort(init?.signal));
    const pending = requestJson('https://provider.test/jobs', (value) => value, {
      signal: controller.signal,
    });
    controller.abort();
    await expect(pending).rejects.toMatchObject({ code: 'canceled' });

    fetchMock.mockImplementation((_input, init) => waitForAbort(init?.signal));
    await expect(
      requestJson('https://provider.test/jobs', (value) => value, { timeoutMs: 10 }),
    ).rejects.toMatchObject({ code: 'timeout' });
  });

  it('honors an already-aborted signal', async () => {
    const controller = new AbortController();
    controller.abort();
    fetchMock.mockImplementation((_input, init) => waitForAbort(init?.signal));
    await expect(
      requestJson('https://provider.test/jobs', (value) => value, { signal: controller.signal }),
    ).rejects.toMatchObject({
      code: 'canceled',
    });
  });
});

describe('redirect policy', () => {
  it('refuses redirects for JSON, empty, upload and download requests by default', async () => {
    fetchMock.mockRejectedValue(new TypeError('redirect refused'));
    const requests = [
      () => requestJson('https://provider.test/jobs', (value) => value),
      () => requestNoContent('https://provider.test/cancel'),
      () => uploadBytes('https://storage.test/upload', new Uint8Array([1]), 'image/png'),
      () => requestBytes('https://cdn.test/asset.png'),
    ];

    for (const request of requests) {
      await expect(request()).rejects.toMatchObject({ code: 'provider-down' });
    }

    expect(fetchMock).toHaveBeenCalledTimes(4);
    for (const [, init] of fetchMock.mock.calls) expect(init?.redirect).toBe('error');
  });
});

describe('HTTP error taxonomy', () => {
  it.each([
    [401, 'auth'],
    [403, 'auth'],
    [429, 'rate-limit'],
    [400, 'invalid-input'],
    [404, 'invalid-input'],
    [422, 'invalid-input'],
    [500, 'provider-down'],
  ])('maps HTTP %i to %s', (status, code) => {
    expect(httpError(status, { message: 'provider detail' })).toMatchObject({
      code,
      message: 'provider detail',
    });
  });

  it('extracts nested messages and uses a bounded fallback', () => {
    expect(httpError(400, { error: { message: 'nested detail' } }).message).toBe('nested detail');
    expect(httpError(400, { detail: 'field detail' }).message).toBe('field detail');
    expect(httpError(418, null).message).toBe('Provider request failed (HTTP 418).');
  });
});

describe('requestNoContent', () => {
  it('accepts an empty success response', async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));
    await expect(
      requestNoContent('https://provider.test/cancel', { method: 'PUT' }),
    ).resolves.toBeUndefined();
  });

  it('surfaces an error response', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ message: 'cannot cancel' }, 409));
    await expect(requestNoContent('https://provider.test/cancel')).rejects.toMatchObject({
      code: 'provider-down',
      message: 'cannot cancel',
    });
  });
});

describe('uploadBytes', () => {
  it('uploads raw bytes with their content type', async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));
    const data = new Uint8Array([1, 2, 3]);
    await uploadBytes('https://storage.test/upload', data, 'image/png');

    const options = fetchMock.mock.calls[0]?.[1];
    expect(options?.method).toBe('PUT');
    expect(options?.body).toBe(data);
    expect(options?.headers).toEqual({ 'content-type': 'image/png' });
  });

  it('preserves a provider error from an unsuccessful upload', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ message: 'expired signature' }, 403));
    await expect(
      uploadBytes('https://storage.test/upload', new Uint8Array([1]), 'image/png'),
    ).rejects.toMatchObject({
      code: 'auth',
      message: 'expired signature',
    });
  });

  it('distinguishes an external upload cancellation', async () => {
    const controller = new AbortController();
    fetchMock.mockImplementation((_input, init) => waitForAbort(init?.signal));
    const pending = uploadBytes('https://storage.test/upload', new Uint8Array([1]), 'image/png', {
      signal: controller.signal,
    });
    controller.abort();
    await expect(pending).rejects.toMatchObject({ code: 'canceled' });
  });
});

describe('requestBytes', () => {
  it('returns the exact downloaded bytes', async () => {
    fetchMock.mockResolvedValue(new Response(new Uint8Array([9, 8, 7]), { status: 200 }));
    await expect(requestBytes('https://cdn.test/asset.png')).resolves.toEqual(
      new Uint8Array([9, 8, 7]),
    );
  });

  it('rejects a truncated download instead of storing partial bytes', async () => {
    fetchMock.mockResolvedValue(
      new Response(
        new ReadableStream({
          start(controller) {
            controller.enqueue(new Uint8Array([1, 2]));
            controller.error(new TypeError('terminated'));
          },
        }),
      ),
    );
    await expect(requestBytes('https://cdn.test/asset.png')).rejects.toMatchObject({
      code: 'provider-down',
      message: 'Could not download the generated asset.',
    });
  });

  it('times out a stream that never finishes', async () => {
    fetchMock.mockImplementation((_input, init) => {
      const stream = new ReadableStream({
        start(controller) {
          init?.signal?.addEventListener(
            'abort',
            () => controller.error(new DOMException('Aborted', 'AbortError')),
            { once: true },
          );
        },
      });
      return Promise.resolve(new Response(stream));
    });
    await expect(
      requestBytes('https://cdn.test/asset.png', { timeoutMs: 10 }),
    ).rejects.toMatchObject({ code: 'timeout' });
  });

  it('times out a slow stream after partial bytes instead of returning them', async () => {
    fetchMock.mockImplementation((_input, init) => {
      const stream = new ReadableStream({
        start(controller) {
          controller.enqueue(new Uint8Array([1, 2]));
          init?.signal?.addEventListener(
            'abort',
            () => controller.error(new DOMException('Aborted', 'AbortError')),
            { once: true },
          );
        },
      });
      return Promise.resolve(new Response(stream));
    });
    await expect(
      requestBytes('https://cdn.test/asset.png', { timeoutMs: 10 }),
    ).rejects.toMatchObject({ code: 'timeout' });
  });

  it('distinguishes an external download cancellation', async () => {
    const controller = new AbortController();
    fetchMock.mockImplementation((_input, init) => waitForAbort(init?.signal));
    const pending = requestBytes('https://cdn.test/asset.png', { signal: controller.signal });
    controller.abort();
    await expect(pending).rejects.toMatchObject({ code: 'canceled' });
  });

  it('surfaces HTTP failures before reading a response body', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ message: 'asset expired' }, 410));
    await expect(requestBytes('https://cdn.test/asset.png')).rejects.toMatchObject({
      code: 'provider-down',
      message: 'asset expired',
    });
  });
});
