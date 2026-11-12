import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiClientError, createApiClient } from '../src/lib/api-client';

afterEach(() => {
  vi.unstubAllGlobals();
});

function stubFetch(responses: { status?: number; body: unknown }[]): ReturnType<typeof vi.fn> {
  const fetchMock = vi.fn();
  for (const response of responses) {
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify(response.body), {
        status: response.status ?? 200,
        headers: { 'content-type': 'application/json' },
      }),
    );
  }
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

const healthBody = { status: 'ok', version: '0.0.0', uptimeSeconds: 3 };
const projectBody = {
  id: 'p1',
  name: 'Demo',
  createdAt: '2026-11-12T08:30:00.000Z',
  updatedAt: '2026-11-12T08:30:00.000Z',
};

describe('api client', () => {
  it('validates and returns a healthy response', async () => {
    stubFetch([{ body: healthBody }]);
    const client = createApiClient();
    expect(await client.health()).toEqual(healthBody);
  });

  it('rejects a response that fails the shared schema', async () => {
    stubFetch([{ body: { status: 'ok' } }]);
    const client = createApiClient();
    await expect(client.health()).rejects.toMatchObject({
      name: 'ApiClientError',
      code: 'INVALID_RESPONSE',
    });
  });

  it('surfaces the server ApiError envelope', async () => {
    stubFetch([{ status: 401, body: { error: { code: 'UNAUTHORIZED', message: 'nope' } } }]);
    const client = createApiClient();
    await expect(client.health()).rejects.toMatchObject({
      name: 'ApiClientError',
      status: 401,
      code: 'UNAUTHORIZED',
    });
  });

  it('falls back to UNKNOWN for non-envelope errors', async () => {
    stubFetch([
      { status: 502, body: { weird: true } },
      { status: 502, body: { weird: true } },
    ]);
    const client = createApiClient();
    await expect(client.health()).rejects.toBeInstanceOf(ApiClientError);
    await expect(createApiClient().health()).rejects.toMatchObject({ code: 'UNKNOWN' });
  });

  it('bootstraps a token and sends it on mutations', async () => {
    const fetchMock = stubFetch([
      { body: { token: 'launch-token' } },
      { status: 201, body: projectBody },
    ]);
    const client = createApiClient();
    await client.bootstrap();
    expect(await client.createProject('Demo')).toEqual(projectBody);
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      '/api/projects',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({ 'x-session-token': 'launch-token' }),
      }),
    );
  });

  it('rejects an invalid project name before calling fetch', async () => {
    const fetchMock = stubFetch([]);
    const client = createApiClient();
    await expect(client.createProject('')).rejects.toThrow();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
