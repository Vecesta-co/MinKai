// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CanvasGraph } from '@minkai/shared';
import { ApiClientError } from '../src/lib/api-http';
import { useAutosave } from '../src/components/canvas/use-autosave';
import { useAutosaveRetry } from '../src/components/canvas/use-autosave-retry';
import { emptyGraph } from '../src/components/canvas/graph-state';
import { PROJECT } from './fixtures/phase8';

interface UpdateInput {
  graph: CanvasGraph;
  expectedRevision: number;
}

function updateMock() {
  return vi.fn(async (_id: string, input: UpdateInput) => ({
    ...PROJECT,
    revision: input.expectedRevision + 1,
    graph: input.graph,
  }));
}

function setup(update: ReturnType<typeof updateMock>, isRunning = false) {
  const graphRef = { current: emptyGraph() };
  const api = { update };
  return renderHook(
    ({ running }: { running: boolean }) =>
      useAutosave({
        api,
        projectId: PROJECT.id,
        graphRef,
        isRunning: running,
      }),
    { initialProps: { running: isRunning } },
  );
}

async function advance(ms: number): Promise<void> {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('useAutosave', () => {
  it('does not write until a project has loaded', async () => {
    vi.useFakeTimers();
    const update = updateMock();
    const { result } = setup(update);

    act(() => result.current.saveNow());
    act(() => {
      window.dispatchEvent(new Event('pagehide'));
    });
    await advance(1000);

    expect(update).not.toHaveBeenCalled();
    expect(result.current.revision).toBe(0);
    expect(result.current.status).toBe('Loaded revision 0');
  });

  it('debounces mutations for 750 ms and advances the revision on success', async () => {
    vi.useFakeTimers();
    const update = updateMock();
    const { result } = setup(update);

    act(() => result.current.loaded(PROJECT));
    act(() => result.current.markDirty());
    expect(result.current.dirty).toBe(true);
    expect(result.current.status).toBe('Unsaved changes');

    await advance(749);
    expect(update).not.toHaveBeenCalled();
    await advance(1);
    expect(update).toHaveBeenCalledTimes(1);
    expect(update.mock.calls[0]?.[1]).toMatchObject({ expectedRevision: 0 });
    expect(result.current.revision).toBe(1);
    expect(result.current.dirty).toBe(false);
    expect(result.current.lastSavedAt).toBeInstanceOf(Date);
  });

  it('saves immediately on an explicit flush and does not repeat an already-saved graph', async () => {
    vi.useFakeTimers();
    const update = updateMock();
    const { result } = setup(update);

    act(() => result.current.loaded(PROJECT));
    act(() => result.current.saveNow());
    await advance(0);
    expect(update).toHaveBeenCalledTimes(1);

    act(() => result.current.saveNow());
    await advance(0);
    expect(update).toHaveBeenCalledTimes(1);
    expect(result.current.revision).toBe(1);
  });

  it('confirms a manual save after autosave without bumping the revision again', async () => {
    vi.useFakeTimers();
    const update = updateMock();
    const { result } = setup(update);

    act(() => result.current.loaded(PROJECT));
    act(() => result.current.markDirty());
    await advance(750);
    expect(update).toHaveBeenCalledTimes(1);
    expect(result.current.revision).toBe(1);
    expect(result.current.lastSavedAt).toBeInstanceOf(Date);

    act(() => result.current.saveNow());
    await advance(0);
    expect(update).toHaveBeenCalledTimes(1);
    expect(result.current.revision).toBe(1);
    expect(result.current.dirty).toBe(false);
  });

  it('pauses after a revision conflict and only clears on reload', async () => {
    vi.useFakeTimers();
    const update = updateMock();
    update.mockRejectedValue(new ApiClientError(409, 'REVISION_CONFLICT', 'stale revision'));
    const { result } = setup(update);

    act(() => result.current.loaded(PROJECT));
    act(() => result.current.markDirty());
    await advance(750);
    expect(update).toHaveBeenCalledTimes(1);
    expect(result.current.conflict).toBe(true);
    expect(result.current.dirty).toBe(true);
    expect(result.current.revision).toBe(0);

    act(() => result.current.markDirty());
    await advance(5000);
    expect(update).toHaveBeenCalledTimes(1);

    act(() => result.current.saveNow());
    await advance(0);
    expect(update).toHaveBeenCalledTimes(1);

    act(() => result.current.loaded({ ...PROJECT, revision: 5 }));
    expect(result.current.conflict).toBe(false);
    expect(result.current.dirty).toBe(false);
    expect(result.current.revision).toBe(5);
  });

  it('retries a network failure once after 2 s and then succeeds', async () => {
    vi.useFakeTimers();
    const update = updateMock();
    update.mockRejectedValueOnce(new TypeError('fetch failed'));
    const { result } = setup(update);

    act(() => result.current.loaded(PROJECT));
    act(() => result.current.markDirty());
    await advance(750);
    expect(update).toHaveBeenCalledTimes(1);

    await advance(1999);
    expect(update).toHaveBeenCalledTimes(1);
    await advance(1);
    expect(update).toHaveBeenCalledTimes(2);
    expect(result.current.error).toBeNull();
    expect(result.current.dirty).toBe(false);
    expect(result.current.revision).toBe(1);
  });

  it('surfaces a retry banner after the single retry also fails', async () => {
    vi.useFakeTimers();
    const update = updateMock();
    update.mockRejectedValue(new TypeError('fetch failed'));
    const { result } = setup(update);

    act(() => result.current.loaded(PROJECT));
    act(() => result.current.markDirty());
    await advance(750);
    await advance(2000);
    expect(update).toHaveBeenCalledTimes(2);
    expect(result.current.error).toBe('fetch failed');
    expect(result.current.dirty).toBe(true);
    expect(result.current.status).toBe('Save failed — Retry');

    act(() => result.current.retry());
    await advance(0);
    expect(update).toHaveBeenCalledTimes(3);
  });

  it('does not save while a run is active and saves when it completes', async () => {
    vi.useFakeTimers();
    const update = updateMock();
    const { result, rerender } = setup(update, true);

    act(() => result.current.loaded(PROJECT));
    act(() => result.current.markDirty());
    await advance(5000);
    expect(update).not.toHaveBeenCalled();

    act(() => result.current.saveNow());
    await advance(0);
    expect(update).not.toHaveBeenCalled();

    rerender({ running: false });
    await advance(750);
    expect(update).toHaveBeenCalledTimes(1);
  });

  it('flushes pending changes on pagehide', async () => {
    vi.useFakeTimers();
    const update = updateMock();
    const { result } = setup(update);

    act(() => result.current.loaded(PROJECT));
    act(() => result.current.markDirty());
    act(() => {
      window.dispatchEvent(new Event('pagehide'));
    });
    await advance(0);
    expect(update).toHaveBeenCalledTimes(1);
  });

  it('flushes pending changes when the editor unmounts', async () => {
    vi.useFakeTimers();
    const update = updateMock();
    const { result, unmount } = setup(update);

    act(() => result.current.loaded(PROJECT));
    act(() => result.current.markDirty());
    unmount();
    await advance(0);
    expect(update).toHaveBeenCalledTimes(1);
  });
});

describe('useAutosaveRetry', () => {
  it('debounces scheduling and allows exactly one retry until reset', async () => {
    vi.useFakeTimers();
    const { result } = renderHook(() => useAutosaveRetry({ debounceMs: 750, retryDelayMs: 2000 }));
    const debounced = vi.fn();

    act(() => result.current.schedule(debounced));
    expect(result.current.hasTimer()).toBe(true);
    await advance(749);
    expect(debounced).not.toHaveBeenCalled();
    await advance(1);
    expect(debounced).toHaveBeenCalledTimes(1);
    expect(result.current.hasTimer()).toBe(false);

    const retried = vi.fn();
    let scheduled = false;
    act(() => {
      scheduled = result.current.takeRetry(retried);
    });
    expect(scheduled).toBe(true);
    await advance(1999);
    expect(retried).not.toHaveBeenCalled();
    await advance(1);
    expect(retried).toHaveBeenCalledTimes(1);

    act(() => {
      scheduled = result.current.takeRetry(retried);
    });
    expect(scheduled).toBe(false);
    await advance(2000);
    expect(retried).toHaveBeenCalledTimes(1);

    act(() => result.current.reset());
    act(() => {
      scheduled = result.current.takeRetry(retried);
    });
    expect(scheduled).toBe(true);
    act(() => result.current.clear());
    expect(result.current.hasTimer()).toBe(false);
    await advance(2000);
    expect(retried).toHaveBeenCalledTimes(1);
  });
});
