// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ThemeProvider, Toaster } from '@minkai/ui';
import { CanvasEditor } from '../src/components/canvas/canvas-editor';
import { ProjectToolbar } from '../src/components/canvas/project-toolbar';
import {
  canvasRunReducer,
  initialRunState,
  type CanvasRunState,
} from '../src/components/canvas/run-state';
import { useCanvasRun } from '../src/components/canvas/use-canvas-run';
import { PROJECT } from './fixtures/phase8';
import { FakeEventSource } from './fake-event-source';
import { stubDomApis } from './dom-setup';

stubDomApis();

interface Call {
  url: string;
  method: string;
}

function stubCanvasApi(runResult?: unknown): Call[] {
  const calls: Call[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      calls.push({ url, method });
      const json = (data: unknown, status = 200): Response =>
        new Response(JSON.stringify(data), {
          status,
          headers: { 'content-type': 'application/json' },
        });

      if (url === '/api/bootstrap') return json({ token: 'test-token' });
      if (url === `/api/projects/${PROJECT.id}` && method === 'GET') return json(PROJECT);
      if (url === '/api/canvas/run' && method === 'POST') return json({ runId: 'run-1' }, 202);
      if (url === '/api/canvas/cancel' && method === 'POST') return json({ canceled: true });
      if (url.startsWith('/api/canvas/runs/') && method === 'GET' && runResult !== undefined) {
        return json(runResult);
      }
      return json({ error: { code: 'RUN_NOT_FOUND', message: 'still running' } }, 404);
    }),
  );
  return calls;
}

function runPolls(calls: Call[]): Call[] {
  return calls.filter((call) => call.method === 'GET' && call.url.startsWith('/api/canvas/runs/'));
}

function runnableGraph() {
  const graph = PROJECT.graph;
  if (!graph) throw new Error('PROJECT fixture must include a graph');
  return graph;
}

function renderEditor() {
  return render(
    <ThemeProvider>
      <CanvasEditor projectId={PROJECT.id} />
      <Toaster />
    </ThemeProvider>,
  );
}

async function startRun(): Promise<FakeEventSource> {
  await screen.findByLabelText('Node Prompt');
  fireEvent.click(screen.getByRole('button', { name: 'Run All' }));
  await waitFor(() => {
    expect(screen.getByTestId('node-status-prompt').getAttribute('data-status')).toBe('queued');
  });
  const source = FakeEventSource.latest();
  return source;
}

function emit(source: FakeEventSource, data: Record<string, unknown>): void {
  act(() => source.emit('canvas-node', data));
}

function statusOf(testId: string): string | null {
  return screen.getByTestId(testId).getAttribute('data-status');
}

function disabled(name: string): boolean {
  return (screen.getByRole('button', { name }) as HTMLButtonElement).disabled;
}

beforeEach(() => {
  FakeEventSource.reset();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('Canvas run UI', () => {
  it('shows queued/running/success/failed badges, locks edits, and exposes the error tooltip', async () => {
    stubCanvasApi();
    renderEditor();
    const source = await startRun();

    expect(disabled('Run All')).toBe(true);
    expect(disabled('Run Selected')).toBe(true);
    expect(disabled('Cancel')).toBe(false);
    const palette = screen.getByRole('complementary', { name: 'Node palette' });
    const paletteButtons = within(palette).getAllByRole('button') as HTMLButtonElement[];
    expect(paletteButtons.every((button) => button.disabled)).toBe(true);

    expect(statusOf('node-status-output')).toBe('queued');
    emit(source, { runId: 'run-1', nodeId: 'prompt', status: 'running' });
    expect(statusOf('node-status-prompt')).toBe('running');
    emit(source, { runId: 'run-1', nodeId: 'prompt', status: 'succeeded' });
    expect(statusOf('node-status-prompt')).toBe('success');

    emit(source, {
      runId: 'run-1',
      nodeId: 'output',
      status: 'failed',
      error: 'Provider failed.\n    at run (runner.ts:10)',
    });
    expect(statusOf('node-status-output')).toBe('failed');
    expect(screen.getByTestId('node-status-output').getAttribute('title')).toBe('Provider failed.');
    expect(screen.getByTestId('run-status').textContent).toContain('1 failed');
    expect(disabled('Cancel')).toBe(true);
  });

  it('marks skipped nodes and completes the toolbar summary', async () => {
    stubCanvasApi();
    renderEditor();
    const source = await startRun();

    emit(source, { runId: 'run-1', nodeId: 'prompt', status: 'succeeded' });
    emit(source, { runId: 'run-1', nodeId: 'output', status: 'skipped' });

    expect(statusOf('node-status-output')).toBe('skipped');
    expect(screen.getByTestId('node-status-output').getAttribute('aria-label')).toBe(
      'Status skipped',
    );
    expect(screen.getByTestId('run-status').textContent).toBe('1/2 succeeded · 1 skipped');
    expect(disabled('Run All')).toBe(false);
  });

  it('ignores frames addressed to a different run', async () => {
    stubCanvasApi();
    renderEditor();
    const source = await startRun();

    emit(source, { runId: 'run-1', nodeId: 'prompt', status: 'succeeded' });
    emit(source, { runId: 'other-run', nodeId: 'prompt', status: 'failed', error: 'boom' });
    expect(statusOf('node-status-prompt')).toBe('success');
  });

  it('cancels with the current run id and leaves terminal states visible', async () => {
    const calls = stubCanvasApi();
    renderEditor();
    const source = await startRun();

    emit(source, { runId: 'run-1', nodeId: 'prompt', status: 'succeeded' });
    emit(source, { runId: 'run-1', nodeId: 'output', status: 'running' });
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    await waitFor(() => {
      expect(calls.some((call) => call.url === '/api/canvas/cancel')).toBe(true);
    });
    expect(screen.getByTestId('run-status').textContent).toContain('cancelling');

    emit(source, { runId: 'run-1', nodeId: 'output', status: 'canceled' });
    expect(screen.getByTestId('run-status').textContent).toContain('Run cancelled');
    expect(statusOf('node-status-output')).toBe('canceled');
    expect(screen.getByTestId('node-status-output').getAttribute('aria-label')).toBe('Canceled');
    expect(screen.getByTestId('node-status-output').getAttribute('title')).toBe(
      'Stopped when the run was cancelled',
    );
    expect(statusOf('node-status-prompt')).toBe('success');
  });

  it('completes from the canvas-run-complete event without polling', async () => {
    vi.useFakeTimers();
    const calls = stubCanvasApi();
    const { result } = renderHook(() => useCanvasRun());

    await act(async () => {
      await result.current.runAll(runnableGraph());
    });
    expect(result.current.runState.lifecycle).toBe('running');

    const source = FakeEventSource.latest();
    act(() => {
      source.emit('canvas-run-complete', {
        runId: 'run-1',
        status: 'succeeded',
        statuses: { prompt: 'succeeded', output: 'succeeded' },
        values: {},
        errors: {},
      });
    });

    expect(result.current.runState.lifecycle).toBe('completed');
    expect(result.current.runState.nodes).toEqual({ prompt: 'success', output: 'success' });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000);
    });
    expect(runPolls(calls)).toHaveLength(0);
  });

  it('falls back to exactly one GET when the completion event is lost', async () => {
    vi.useFakeTimers();
    const calls = stubCanvasApi({
      runId: 'run-1',
      status: 'succeeded',
      statuses: { prompt: 'succeeded', output: 'succeeded' },
      values: {},
      errors: {},
    });
    const { result } = renderHook(() => useCanvasRun());

    await act(async () => {
      await result.current.runAll(runnableGraph());
    });
    expect(runPolls(calls)).toHaveLength(0);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(4999);
    });
    expect(runPolls(calls)).toHaveLength(0);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });
    expect(result.current.runState.lifecycle).toBe('completed');
    expect(runPolls(calls)).toHaveLength(1);
  });
});

describe('ProjectToolbar run controls', () => {
  function toolbarRun(state: CanvasRunState, selectedCount: number) {
    return render(
      <ProjectToolbar
        projectName="Harbor"
        revision={2}
        dirty={false}
        saving={false}
        canSave
        status="Saved revision 2"
        run={{
          state,
          nodeCount: 2,
          selectedCount,
          onRunAll: () => undefined,
          onRunSelected: () => undefined,
          onCancel: () => undefined,
        }}
        onSave={() => undefined}
        onReload={() => undefined}
      />,
    );
  }

  function startedState(): CanvasRunState {
    return canvasRunReducer(initialRunState(), {
      type: 'start',
      runId: 'run-1',
      nodeIds: ['prompt', 'output'],
    });
  }

  it('enables Run All and only enables Run Selected with a selection', () => {
    toolbarRun(initialRunState(), 0);
    expect(disabled('Run All')).toBe(false);
    expect(disabled('Run Selected')).toBe(true);
    expect(disabled('Cancel')).toBe(true);
    expect(screen.getByTestId('run-status').textContent).toBe('Not run yet');

    cleanup();
    toolbarRun(initialRunState(), 1);
    expect(disabled('Run Selected')).toBe(false);
  });

  it('swaps the controls while running', () => {
    toolbarRun(startedState(), 1);
    expect(disabled('Run All')).toBe(true);
    expect(disabled('Run Selected')).toBe(true);
    expect(disabled('Cancel')).toBe(false);
    expect(screen.getByTestId('run-status').textContent).toContain('0/2 done');
  });
});
