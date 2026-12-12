// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Asset, Job } from '@minkai/shared';
import { useStudioHistory } from '../src/lib/use-studio-history';
import { stubDomApis } from './dom-setup';
import { FakeEventSource } from './fake-event-source';

stubDomApis();

// Capture the toast Undo action so a test can fire it without rendering sonner.
const toastState = vi.hoisted(() => ({
  calls: [] as { message: string; onClick?: () => void }[],
  errors: 0,
}));

vi.mock('@minkai/ui', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@minkai/ui')>();
  const toast = Object.assign(
    (message: string, options?: { action?: { onClick: () => void } }) => {
      toastState.calls.push({ message, onClick: options?.action?.onClick });
    },
    {
      error: () => {
        toastState.errors += 1;
      },
      success: () => {},
    },
  );
  return { ...actual, toast };
});

const NEWEST = '2026-11-14T08:30:00.000Z';
const NEWER = '2026-11-13T08:30:00.000Z';
const OLDER = '2026-11-12T08:30:00.000Z';
const UNDO_MS = 5000;

function asset(id: string, jobId: string, createdAt: string): Asset {
  return {
    id,
    projectId: null,
    jobId,
    kind: 'image',
    mimeType: 'image/png',
    path: `assets/ab/${id}.png`,
    bytes: 100,
    width: 512,
    height: 512,
    durationMs: null,
    favorite: false,
    createdAt,
  };
}

const A1 = asset('a1', 'j1', NEWER);
const A2 = asset('a2', 'j2', OLDER);
const A3 = asset('a3', 'j3', NEWEST);

const JOB3: Job = {
  id: 'j3',
  projectId: null,
  providerId: 'mock-local',
  modelId: 'sd-1.5',
  capability: 'text-to-image',
  status: 'succeeded',
  progress: 1,
  attempts: 1,
  input: { prompt: 'new render' },
  error: null,
  errorCode: null,
  cost: null,
  createdAt: NEWEST,
  updatedAt: NEWEST,
};

interface FetchCall {
  url: string;
  method: string;
  body: unknown;
}

function stubApi(opts: { favoriteStatus?: number } = {}): FetchCall[] {
  const calls: FetchCall[] = [];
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
      if (url === '/api/jobs?limit=100') return json([]);
      if (url === '/api/assets') return json([A1, A2]);
      if (url === '/api/assets?jobId=j3') return json([A3]);
      if (url === '/api/bootstrap') return json({ token: 'test-token' });
      if (url === '/api/assets/a1/favorite' && method === 'PATCH') {
        const status = opts.favoriteStatus ?? 200;
        if (status >= 400) return json({ error: { code: 'INTERNAL', message: 'nope' } }, status);
        return json({ ...A1, favorite: (body as { favorite: boolean }).favorite });
      }
      if (url === '/api/assets/a1' && method === 'DELETE')
        return new Response(null, { status: 204 });
      return json({ error: { code: 'NOT_FOUND', message: `Unexpected ${method} ${url}` } }, 404);
    }),
  );
  return calls;
}

function ids(result: { current: { assets: Asset[] } }): string[] {
  return result.current.assets.map((a) => a.id);
}

beforeEach(() => {
  vi.useRealTimers();
  FakeEventSource.reset();
  localStorage.clear();
  toastState.calls.length = 0;
  toastState.errors = 0;
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('useStudioHistory', () => {
  it('loads assets newest first', async () => {
    stubApi();
    const { result } = renderHook(() => useStudioHistory());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(ids(result)).toEqual(['a1', 'a2']);
    expect(result.current.galleryItems).toHaveLength(2);
  });

  it('hides a deleted asset, survives a refresh, and restores it on Undo', async () => {
    const calls = stubApi();
    const { result } = renderHook(() => useStudioHistory());
    await waitFor(() => expect(ids(result)).toEqual(['a1', 'a2']));

    act(() => result.current.remove('a1'));
    expect(ids(result)).toEqual(['a2']);

    // A refresh inside the undo window must not resurrect the pending delete.
    await act(async () => {
      await result.current.refresh();
    });
    expect(ids(result)).toEqual(['a2']);

    const undo = toastState.calls.at(-1)?.onClick;
    expect(undo).toBeTypeOf('function');
    act(() => undo?.());
    expect(ids(result)).toEqual(['a1', 'a2']);
    expect(calls.some((c) => c.method === 'DELETE')).toBe(false);
  });

  it('commits the delete once the undo window elapses', async () => {
    const calls = stubApi();
    const { result } = renderHook(() => useStudioHistory());
    await waitFor(() => expect(ids(result)).toEqual(['a1', 'a2']));

    // Load with real timers, then freeze time only around the deferred commit.
    vi.useFakeTimers();
    act(() => result.current.remove('a1'));
    expect(ids(result)).toEqual(['a2']);
    expect(calls.some((c) => c.method === 'DELETE')).toBe(false);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(UNDO_MS);
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(calls.some((c) => c.url === '/api/assets/a1' && c.method === 'DELETE')).toBe(true);
    vi.useRealTimers();
  });

  it('applies a favorite optimistically', async () => {
    stubApi();
    const { result } = renderHook(() => useStudioHistory());
    await waitFor(() => expect(ids(result)).toEqual(['a1', 'a2']));
    await act(async () => {
      await result.current.favorite('a1', true);
    });
    expect(result.current.assets.find((a) => a.id === 'a1')?.favorite).toBe(true);
    expect(toastState.errors).toBe(0);
  });

  it('rolls back a favorite when the server rejects it', async () => {
    stubApi({ favoriteStatus: 500 });
    const { result } = renderHook(() => useStudioHistory());
    await waitFor(() => expect(ids(result)).toEqual(['a1', 'a2']));
    await act(async () => {
      await result.current.favorite('a1', true);
    });
    expect(result.current.assets.find((a) => a.id === 'a1')?.favorite).toBe(false);
    expect(toastState.errors).toBe(1);
  });

  it('merges assets from a succeeded job event', async () => {
    stubApi();
    const { result } = renderHook(() => useStudioHistory());
    await waitFor(() => expect(ids(result)).toEqual(['a1', 'a2']));
    act(() => {
      FakeEventSource.latest().emit('job', JOB3);
    });
    await waitFor(() => expect(ids(result)).toEqual(['a3', 'a1', 'a2']));
    expect(result.current.jobs.some((j) => j.id === 'j3')).toBe(true);
  });
});
