// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Asset } from '@minkai/shared';
import { useStudioReference } from '../src/lib/use-studio-reference';

const SAVED: Asset = {
  id: 'saved-reference',
  projectId: null,
  jobId: 'job-1',
  kind: 'image',
  mimeType: 'image/png',
  path: 'assets/ab/reference.png',
  bytes: 5,
  width: 64,
  height: 32,
  durationMs: null,
  favorite: false,
  createdAt: '2026-11-28T00:00:00.000Z',
};

interface ApiCall {
  url: string;
  method: string;
  body: unknown;
}

function stubApi(options: { getStatus?: number; uploadStatus?: number } = {}): ApiCall[] {
  const calls: ApiCall[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      const body = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined;
      calls.push({ url, method, body });
      const json = (data: unknown, status = 200): Response =>
        new Response(JSON.stringify(data), {
          status,
          headers: { 'content-type': 'application/json' },
        });
      if (url === '/api/bootstrap') return json({ token: 'test-token' });
      if (url === '/api/assets/saved-reference') {
        const status = options.getStatus ?? 200;
        return status === 200
          ? json(SAVED)
          : json({ error: { code: 'NOT_FOUND', message: 'Missing reference' } }, status);
      }
      if (url === '/api/assets' && method === 'POST') {
        const status = options.uploadStatus ?? 200;
        return status === 200
          ? json({ ...SAVED, id: 'uploaded-reference' })
          : json({ error: { code: 'INVALID', message: 'Rejected' } }, status);
      }
      return json({ error: { code: 'NOT_FOUND', message: `Unexpected ${method} ${url}` } }, 404);
    }),
  );
  return calls;
}

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('useStudioReference', () => {
  it('restores a known reference without fetching it', async () => {
    const calls = stubApi();
    const { result } = renderHook(() => useStudioReference(SAVED.id, [SAVED], vi.fn(), vi.fn()));
    await waitFor(() => expect(result.current.reference).toEqual(SAVED));
    expect(calls).toHaveLength(0);
  });

  it('fetches a persisted reference that is not in the current asset list', async () => {
    const calls = stubApi();
    const { result } = renderHook(() => useStudioReference(SAVED.id, [], vi.fn(), vi.fn()));
    await waitFor(() => expect(result.current.reference).toEqual(SAVED));
    expect(calls).toEqual([{ url: '/api/assets/saved-reference', method: 'GET', body: undefined }]);
  });

  it('clears a missing persisted reference without surfacing a stale asset', async () => {
    stubApi({ getStatus: 404 });
    const reportError = vi.fn();
    const { result } = renderHook(() => useStudioReference(SAVED.id, [], vi.fn(), reportError));
    await waitFor(() => expect(result.current.reference).toBeNull());
    expect(reportError).not.toHaveBeenCalled();
  });

  it('uploads image bytes and stores the returned asset id', async () => {
    const calls = stubApi();
    const reportError = vi.fn();
    const update = vi.fn();
    const { result, rerender } = renderHook(
      ({ referenceId }: { referenceId: string | null }) =>
        useStudioReference(referenceId, [], update, reportError),
      { initialProps: { referenceId: null as string | null } },
    );
    update.mockImplementation((patch: { referenceAssetId: string | null }) => {
      rerender({ referenceId: patch.referenceAssetId });
    });
    const file = new File(['hello'], 'reference.png', { type: 'image/png' });

    await act(async () => {
      await result.current.uploadReference(file);
    });

    expect(reportError).not.toHaveBeenCalled();
    expect(result.current.reference?.id).toBe('uploaded-reference');
    expect(result.current.uploading).toBe(false);
    expect(update).toHaveBeenCalledWith({ referenceAssetId: 'uploaded-reference' });
    expect(calls.at(-1)).toMatchObject({
      url: '/api/assets',
      method: 'POST',
      body: { mimeType: 'image/png', dataBase64: 'aGVsbG8=' },
    });
  });

  it('reports upload failures and always clears the uploading state', async () => {
    stubApi({ uploadStatus: 400 });
    const update = vi.fn();
    const reportError = vi.fn();
    const { result } = renderHook(() => useStudioReference(null, [], update, reportError));
    const file = new File(['hello'], 'reference.png', { type: 'image/png' });

    await act(async () => {
      await result.current.uploadReference(file);
    });

    expect(result.current.reference).toBeNull();
    expect(result.current.uploading).toBe(false);
    expect(update).not.toHaveBeenCalled();
    expect(reportError).toHaveBeenCalledOnce();
  });

  it('clears the selected reference', async () => {
    const update = vi.fn();
    const { result, rerender } = renderHook(
      ({ referenceId }: { referenceId: string | null }) =>
        useStudioReference(referenceId, [SAVED], update, vi.fn()),
      { initialProps: { referenceId: SAVED.id as string | null } },
    );
    await waitFor(() => expect(result.current.reference).toEqual(SAVED));

    act(() => {
      result.current.clearReference();
      rerender({ referenceId: null });
    });

    expect(result.current.reference).toBeNull();
    expect(update).toHaveBeenCalledWith({ referenceAssetId: null });
  });
});
