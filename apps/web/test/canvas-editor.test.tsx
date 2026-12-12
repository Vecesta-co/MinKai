// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ThemeProvider, Toaster } from '@minkai/ui';
import { CanvasEditor } from '../src/components/canvas/canvas-editor';
import { PROJECT } from './fixtures/phase8';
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
        typeof init?.body === 'string' ? (JSON.parse(init.body) as Record<string, unknown>) : {};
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
        return json({ ...PROJECT, revision: 1, graph: body.graph });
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

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('CanvasEditor', () => {
  it('loads a GraphV2 document and renders its typed nodes', async () => {
    stubProjectApi(200);
    renderEditor();

    expect(await screen.findByLabelText('Node Prompt')).toBeDefined();
    expect(screen.getByLabelText('Node Output')).toBeDefined();
    expect(screen.getByText('Harbor at dusk')).toBeDefined();
    expect(screen.getByText('revision 0')).toBeDefined();
    expect(screen.getByRole('complementary', { name: 'Node palette' })).toBeDefined();
  });

  it('shows the conflict toast on a 409 save and does not overwrite the graph', async () => {
    const calls = stubProjectApi(409);
    renderEditor();

    await screen.findByLabelText('Node Prompt');
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByText('This project changed elsewhere — reload')).toBeDefined();
    const puts = calls.filter((call) => call.method === 'PUT');
    expect(puts).toHaveLength(1);
    expect(puts[0]?.body.expectedRevision).toBe(0);
    expect(screen.getByText('revision 0')).toBeDefined();
  });

  it('advances the local revision after a successful save', async () => {
    stubProjectApi(200);
    renderEditor();

    await screen.findByLabelText('Node Prompt');
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(screen.getByText('revision 1')).toBeDefined());
    expect(await screen.findByText('Project saved.')).toBeDefined();
  });
});
