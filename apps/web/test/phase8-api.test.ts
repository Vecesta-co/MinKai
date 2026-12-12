import { afterEach, describe, expect, it, vi } from 'vitest';
import { createPhase8ApiClient } from '../src/lib/phase8-api';

function stubJson(body: unknown, status = 200): ReturnType<typeof vi.fn> {
  const fetchMock = vi.fn().mockResolvedValueOnce(
    new Response(JSON.stringify(body), {
      status,
      headers: { 'content-type': 'application/json' },
    }),
  );
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('phase 8 API client', () => {
  it('bootstraps a token and starts an App run with validated values', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ token: 'app-token' }), { status: 200 }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ appId: 'demo-app', runId: 'r1' }), { status: 202 }),
      );
    vi.stubGlobal('fetch', fetchMock);
    const accepted = await createPhase8ApiClient().runApp('demo-app', { prompt: 'A lantern' });
    expect(accepted).toEqual({ appId: 'demo-app', runId: 'r1' });
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      '/api/apps/demo-app/run',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({ 'x-session-token': 'app-token' }),
        body: JSON.stringify({ values: { prompt: 'A lantern' }, projectId: null }),
      }),
    );
  });

  it('validates the discriminated App run status', async () => {
    stubJson({
      appId: 'demo-app',
      status: 'finished',
      result: {
        runId: 'r1',
        status: 'succeeded',
        statuses: { output: 'succeeded' },
        values: { output: { assetIds: ['a1'], kind: 'image' } },
        errors: {},
      },
    });
    const status = await createPhase8ApiClient().appRunStatus('demo-app', 'r1');
    expect(status.result?.values.output?.assetIds).toEqual(['a1']);
  });

  it('returns preset exports as raw text with filters', async () => {
    const text = '{"version":1,"presets":[]}\n';
    const fetchMock = vi.fn().mockResolvedValueOnce(new Response(text, { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    expect(await createPhase8ApiClient().exportPresets({ q: 'lantern', favorite: 'true' })).toBe(
      text,
    );
    expect(fetchMock).toHaveBeenCalledWith('/api/presets/export?q=lantern&favorite=true', {
      method: 'GET',
      headers: {},
    });
  });

  it('rejects oversized preset import text before fetch', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    await expect(createPhase8ApiClient().importPresets('x'.repeat(524_289))).rejects.toThrow();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
