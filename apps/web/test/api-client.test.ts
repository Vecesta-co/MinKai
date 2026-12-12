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

  it('lists projects newest first from the server', async () => {
    const fetchMock = stubFetch([{ body: [projectBody] }]);
    expect(await createApiClient().projects()).toEqual([projectBody]);
    expect(fetchMock).toHaveBeenCalledWith('/api/projects', expect.anything());
  });

  it('rejects an invalid project name before calling fetch', async () => {
    const fetchMock = stubFetch([]);
    const client = createApiClient();
    await expect(client.createProject('')).rejects.toThrow();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

const now = '2026-11-12T08:30:00.000Z';
const providerInfo = {
  id: 'mock-hosted',
  displayName: 'Mock Hosted API',
  kind: 'hosted',
  requiresKey: true,
  capabilities: ['text-to-image'],
  models: [{ id: 'mock-image', name: 'Mock Image 1.0', capability: 'text-to-image' }],
  key: null,
  status: 'needs-key',
  verification: 'mock',
};
const maskedKey = { providerId: 'mock-hosted', last4: 'abcd', updatedAt: now };
const modelInfo = {
  id: 'sd-1.5',
  name: 'Stable Diffusion 1.5',
  provider: 'mock-local',
  capabilities: ['text-to-image'],
  params: { type: 'object' },
  defaults: { width: 512, height: 512, steps: 20, guidance: 7.5 },
  requirement: null,
};
const jobBody = {
  id: 'j1',
  projectId: null,
  providerId: 'mock-local',
  modelId: 'sd-1.5',
  capability: 'text-to-image',
  status: 'queued',
  progress: 0,
  attempts: 0,
  input: {},
  error: null,
  errorCode: null,
  cost: null,
  createdAt: now,
  updatedAt: now,
};
const assetBody = {
  id: 'a1',
  projectId: null,
  jobId: 'j1',
  kind: 'image',
  mimeType: 'image/png',
  path: 'assets/ab/abc.png',
  bytes: 100,
  width: 512,
  height: 512,
  durationMs: null,
  favorite: false,
  createdAt: now,
};

describe('api client phase 4', () => {
  it('lists providers', async () => {
    stubFetch([{ body: [providerInfo] }]);
    expect(await createApiClient().providers()).toEqual([providerInfo]);
  });

  it('configures a key with a session token and returns only the masked value', async () => {
    const fetchMock = stubFetch([{ body: { token: 't' } }, { body: maskedKey }]);
    const client = createApiClient();
    expect(await client.configureKey('mock-hosted', 'mock-secret-abcd')).toEqual(maskedKey);
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      '/api/providers/mock-hosted/key',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({ 'x-session-token': 't' }),
        body: JSON.stringify({ apiKey: 'mock-secret-abcd' }),
      }),
    );
  });

  it('rejects an empty key before calling fetch', async () => {
    const fetchMock = stubFetch([]);
    await expect(createApiClient().configureKey('mock-hosted', '')).rejects.toThrow();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('deletes a key and tolerates a 204 with no body', async () => {
    const fetchMock = stubFetch([{ body: { token: 't' } }, { status: 204, body: undefined }]);
    await expect(createApiClient().deleteKey('mock-hosted')).resolves.toBeUndefined();
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      '/api/providers/mock-hosted/key',
      expect.objectContaining({ method: 'DELETE' }),
    );
  });

  it('tests a provider connection', async () => {
    stubFetch([{ body: { token: 't' } }, { body: { ok: true } }]);
    expect(await createApiClient().testProvider('mock-hosted')).toEqual({ ok: true });
  });

  it('lists models', async () => {
    stubFetch([{ body: [modelInfo] }]);
    expect(await createApiClient().models()).toEqual([modelInfo]);
  });

  it('creates a job with a session token', async () => {
    const fetchMock = stubFetch([{ body: { token: 't' } }, { status: 201, body: jobBody }]);
    const client = createApiClient();
    const created = await client.createJob({
      providerId: 'mock-local',
      modelId: 'sd-1.5',
      capability: 'text-to-image',
      prompt: 'a cat',
      params: {},
      inputs: [],
    });
    expect(created).toEqual(jobBody);
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      '/api/jobs',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({ 'x-session-token': 't' }),
      }),
    );
  });

  it('cancels a job', async () => {
    stubFetch([{ body: { token: 't' } }, { body: { ...jobBody, status: 'canceled' } }]);
    const canceled = await createApiClient().cancelJob('j1');
    expect(canceled.status).toBe('canceled');
  });

  it('lists assets for a job', async () => {
    const fetchMock = stubFetch([{ body: [assetBody] }]);
    expect(await createApiClient().assets('j1')).toEqual([assetBody]);
    expect(fetchMock).toHaveBeenNthCalledWith(1, '/api/assets?jobId=j1', expect.anything());
  });
});

describe('api client phase 5', () => {
  it('uploads a reference asset with a session token', async () => {
    const fetchMock = stubFetch([
      { body: { token: 't' } },
      { status: 201, body: { ...assetBody, jobId: null } },
    ]);
    const asset = await createApiClient().uploadAsset('image/png', 'AAAA');
    expect(asset.jobId).toBeNull();
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      '/api/assets',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({ 'x-session-token': 't' }),
        body: JSON.stringify({ mimeType: 'image/png', dataBase64: 'AAAA' }),
      }),
    );
  });

  it('rejects an unsupported upload mime before calling fetch', async () => {
    const fetchMock = stubFetch([]);
    await expect(createApiClient().uploadAsset('image/gif', 'AAAA')).rejects.toThrow();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('sets favorite via PATCH', async () => {
    const fetchMock = stubFetch([
      { body: { token: 't' } },
      { body: { ...assetBody, favorite: true } },
    ]);
    const asset = await createApiClient().setFavorite('a1', true);
    expect(asset.favorite).toBe(true);
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      '/api/assets/a1/favorite',
      expect.objectContaining({ method: 'PATCH', body: JSON.stringify({ favorite: true }) }),
    );
  });

  it('deletes an asset and tolerates a 204', async () => {
    const fetchMock = stubFetch([{ body: { token: 't' } }, { status: 204, body: undefined }]);
    await expect(createApiClient().deleteAsset('a1')).resolves.toBeUndefined();
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      '/api/assets/a1',
      expect.objectContaining({ method: 'DELETE' }),
    );
  });

  it('gets a single job and lists jobs with a limit', async () => {
    stubFetch([{ body: jobBody }]);
    expect(await createApiClient().getJob('j1')).toEqual(jobBody);
    const fetchMock = stubFetch([{ body: [jobBody] }]);
    expect(await createApiClient().jobs({ limit: 20 })).toEqual([jobBody]);
    expect(fetchMock).toHaveBeenNthCalledWith(1, '/api/jobs?limit=20', expect.anything());
  });
});

const comfyStatusBody = {
  reachable: true,
  baseUrl: 'http://127.0.0.1:8188',
  version: '0.3.60',
  devices: [],
  nodeCount: 5,
  models: {},
  templates: [],
  installGuide: null,
  error: null,
};
const preflightBody = {
  ok: true,
  missingNodes: [],
  missingModels: [],
  resolved: [],
  message: null,
};
const enhanceResultBody = { original: 'a cat', enhanced: 'a majestic cat', model: 'llama3' };

describe('api client phase 6', () => {
  it('fetches ComfyUI discovery status', async () => {
    const fetchMock = stubFetch([{ body: comfyStatusBody }]);
    expect(await createApiClient().comfyStatus()).toEqual(comfyStatusBody);
    expect(fetchMock).toHaveBeenNthCalledWith(1, '/api/comfyui/status', expect.anything());
  });

  it('reads and saves provider settings with a session token', async () => {
    stubFetch([{ body: { baseUrl: 'http://127.0.0.1:8188' } }]);
    expect(await createApiClient().providerSettings('comfyui')).toEqual({
      baseUrl: 'http://127.0.0.1:8188',
    });
    const fetchMock = stubFetch([
      { body: { token: 't' } },
      { body: { baseUrl: 'http://127.0.0.1:9000' } },
    ]);
    const saved = await createApiClient().saveProviderSettings('comfyui', {
      baseUrl: 'http://127.0.0.1:9000',
    });
    expect(saved).toEqual({ baseUrl: 'http://127.0.0.1:9000' });
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      '/api/providers/comfyui/settings',
      expect.objectContaining({
        method: 'PUT',
        headers: expect.objectContaining({ 'x-session-token': 't' }),
        body: JSON.stringify({ baseUrl: 'http://127.0.0.1:9000' }),
      }),
    );
  });

  it('runs a ComfyUI preflight with a session token', async () => {
    const fetchMock = stubFetch([{ body: { token: 't' } }, { body: preflightBody }]);
    expect(await createApiClient().comfyPreflight('comfyui-sd15-t2i')).toEqual(preflightBody);
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      '/api/comfyui/preflight',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ modelId: 'comfyui-sd15-t2i' }),
      }),
    );
  });

  it('enhances a prompt with the selected mode and a session token', async () => {
    const fetchMock = stubFetch([{ body: { token: 't' } }, { body: enhanceResultBody }]);
    expect(await createApiClient().enhancePrompt('a cat', 'image')).toEqual(enhanceResultBody);
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      '/api/llm/enhance',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({ 'x-session-token': 't' }),
        body: JSON.stringify({ prompt: 'a cat', mode: 'image' }),
      }),
    );
  });

  it('rejects an empty enhance prompt before calling fetch', async () => {
    const fetchMock = stubFetch([]);
    await expect(createApiClient().enhancePrompt('', 'image')).rejects.toThrow();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
