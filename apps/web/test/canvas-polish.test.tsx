// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ThemeProvider, Toaster } from '@minkai/ui';
import { CanvasEditor } from '../src/components/canvas/canvas-editor';
import { PROJECT } from './fixtures/phase8';
import { FakeEventSource } from './fake-event-source';
import { stubDomApis } from './dom-setup';

stubDomApis();

interface Call {
  url: string;
  method: string;
  body: Record<string, unknown>;
}

function stubProjectApi(saveStatus: 200 | 409): Call[] {
  const calls: Call[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      const body =
        typeof init?.body === 'string'
          ? (JSON.parse(init.body) as Record<string, unknown>)
          : {};
      calls.push({ url, method, body });
      const json = (data: unknown, status = 200): Response =>
        new Response(JSON.stringify(data), {
          status,
          headers: { 'content-type': 'application/json' },
        });

      if (url === '/api/bootstrap') return json({ token: 'test-token' });
      if (url === `/api/projects/${PROJECT.id}` && method === 'GET') return json(PROJECT);
      if (url === `/api/projects/${PROJECT.id}` && method === 'PUT') {
        if (saveStatus === 409) {
          return json({ error: { code: 'REVISION_CONFLICT', message: 'stale revision' } }, 409);
        }
        const expected = typeof body.expectedRevision === 'number' ? body.expectedRevision : 0;
        return json({ ...PROJECT, revision: expected + 1, graph: body.graph });
      }
      return json({ error: { code: 'NOT_FOUND', message: `Unexpected request: ${url}` } }, 404);
    }),
  );
  return calls;
}

function renderEditor() {
  return render(
    <ThemeProvider>
      <CanvasEditor projectId={PROJECT.id} />
      <Toaster />
    </ThemeProvider>,
  );
}

beforeEach(() => {
  FakeEventSource.reset();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('Canvas editor polish', () => {
  it('renders the minimap and controls with accessible labels', async () => {
    stubProjectApi(200);
    renderEditor();
    await screen.findByLabelText('Node Prompt');

    expect(screen.getByLabelText('Canvas minimap')).toBeDefined();
    expect(screen.getByLabelText('Canvas controls')).toBeDefined();
  });

  it('selects all with Ctrl+A, deletes the batch, and restores it with Ctrl+Z', async () => {
    stubProjectApi(200);
    renderEditor();
    await screen.findByLabelText('Node Prompt');

    fireEvent.keyDown(document, { key: 'a', ctrlKey: true });
    fireEvent.keyDown(document, { key: 'Delete' });
    expect(screen.queryByLabelText('Node Prompt')).toBeNull();
    expect(screen.queryByLabelText('Node Output')).toBeNull();

    fireEvent.keyDown(document, { key: 'z', ctrlKey: true });
    expect(screen.getByLabelText('Node Prompt')).toBeDefined();
    expect(screen.getByLabelText('Node Output')).toBeDefined();
  });

  it('copies the whole selection and pastes a remapped copy', async () => {
    const calls = stubProjectApi(200);
    renderEditor();
    await screen.findByLabelText('Node Prompt');

    fireEvent.keyDown(document, { key: 'a', ctrlKey: true });
    fireEvent.keyDown(document, { key: 'c', ctrlKey: true });
    fireEvent.keyDown(document, { key: 'v', ctrlKey: true });

    expect(screen.getAllByLabelText('Node Prompt')).toHaveLength(2);
    expect(screen.getAllByLabelText('Node Output')).toHaveLength(2);

    fireEvent.keyDown(document, { key: 'z', ctrlKey: true });
    expect(screen.getAllByLabelText('Node Prompt')).toHaveLength(1);
    // Copy itself is not a mutation; paste created exactly one history entry.
    expect(calls.filter((call) => call.method === 'PUT')).toHaveLength(0);
  });

  it('flushes the save from Cmd/Ctrl+S', async () => {
    const calls = stubProjectApi(200);
    renderEditor();
    await screen.findByLabelText('Node Prompt');

    fireEvent.keyDown(document, { key: 's', ctrlKey: true });
    await waitFor(() => {
      expect(calls.filter((call) => call.method === 'PUT')).toHaveLength(1);
    });
    expect(await screen.findByText('Project saved.')).toBeDefined();
  });

  it('shows the non-destructive conflict banner and reloads the latest revision', async () => {
    const calls = stubProjectApi(409);
    renderEditor();
    await screen.findByLabelText('Node Prompt');

    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(
      await screen.findByText('This project changed elsewhere — Reload'),
    ).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: 'Reload latest' }));
    await waitFor(() => {
      expect(screen.queryByTestId('save-banner')).toBeNull();
    });
    expect(calls.filter((call) => call.method === 'GET').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('revision 0')).toBeDefined();
  });
});
