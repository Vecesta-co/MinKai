// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router';
import { ThemeProvider } from '@minkai/ui';
import { AppsPage } from '../src/pages/apps';
import { APP, jsonFile, stubPhase8Api } from './fixtures/phase8';
import { stubDomApis } from './dom-setup';

stubDomApis();

function renderPage(path = '/apps') {
  return render(
    <ThemeProvider>
      <MemoryRouter initialEntries={[path]}>
        <AppsPage />
      </MemoryRouter>
    </ThemeProvider>,
  );
}

async function openApp(): Promise<void> {
  fireEvent.click(await screen.findByRole('button', { name: 'Open App' }));
  await screen.findByRole('heading', { name: APP.name });
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('Apps page', () => {
  it('generates a form, runs the App and displays its asset result', async () => {
    const state = stubPhase8Api();
    renderPage();
    await openApp();
    expect((screen.getByLabelText('Scene') as HTMLTextAreaElement).value).toBe(
      'A paper lantern at dusk',
    );
    expect((screen.getByLabelText('Detail') as HTMLSelectElement).value).toBe('8');
    fireEvent.change(screen.getByLabelText('Scene'), {
      target: { value: 'A brass lantern in the rain' },
    });
    fireEvent.change(screen.getByLabelText('Detail'), { target: { value: '12' } });
    fireEvent.click(screen.getByRole('button', { name: 'Run App' }));
    await waitFor(() => {
      const call = state.calls.find((entry) => entry.url === `/api/apps/${APP.id}/run`);
      expect(call?.body).toMatchObject({
        values: { scene: 'A brass lantern in the rain', detail: 12, steps: 8 },
      });
      expect(call?.headers['x-session-token']).toBe('test-token');
    });
    expect(await screen.findByText('Running App through the job engine…')).toBeDefined();
    const image = await screen.findByRole('img', { name: 'App result' });
    expect(image.getAttribute('src')).toBe('/api/assets/a1/file');
    expect(screen.getAllByText('succeeded')).toHaveLength(2);
  });

  it('validates exposed constraints before creating a run', async () => {
    const state = stubPhase8Api();
    renderPage(`/apps?app=${APP.id}`);
    fireEvent.change(await screen.findByLabelText('Steps'), { target: { value: '99' } });
    fireEvent.submit(screen.getByRole('form', { name: 'App form' }));
    expect(await screen.findByText('Must be at most 50.')).toBeDefined();
    expect(state.calls.some((call) => call.url === `/api/apps/${APP.id}/run`)).toBe(false);
  });

  it('cancels an active App run', async () => {
    const state = stubPhase8Api([
      { appId: APP.id, status: 'running', result: null },
      {
        appId: APP.id,
        status: 'finished',
        result: { runId: 'r1', status: 'canceled', statuses: {}, values: {}, errors: {} },
      },
    ]);
    renderPage(`/apps?app=${APP.id}`);
    fireEvent.click(await screen.findByRole('button', { name: 'Run App' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Cancel' }));
    await waitFor(() => {
      expect(
        state.calls.some(
          (call) => call.url === `/api/apps/${APP.id}/runs/r1/cancel` && call.method === 'POST',
        ),
      ).toBe(true);
    });
    expect(await screen.findByText('This run was canceled.')).toBeDefined();
  });

  it('previews the exact App form and plan before importing it', async () => {
    const state = stubPhase8Api();
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Import App' }));
    fireEvent.change(screen.getByLabelText('Choose App file'), {
      target: { files: [jsonFile(APP)] },
    });
    const preview = await screen.findByRole('region', { name: 'App import preview' });
    expect(within(preview).getByText('Form (3 fields)')).toBeDefined();
    expect(within(preview).getByText('3 nodes · 2 connections')).toBeDefined();
    expect(within(preview).getByText(/sd-1.5 · mock-local/)).toBeDefined();
    expect(
      state.calls.some((call) => call.url === '/api/apps/import' && call.method === 'POST'),
    ).toBe(false);
    fireEvent.click(within(preview).getByRole('button', { name: 'Add App' }));
    await screen.findByRole('heading', { name: APP.name });
    expect(
      state.calls.find((call) => call.url === '/api/apps/import' && call.method === 'POST')
        ?.headers['x-session-token'],
    ).toBe('test-token');
  });

  it('rejects a malformed App file without requesting a preview', async () => {
    const state = stubPhase8Api();
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Import App' }));
    fireEvent.change(screen.getByLabelText('Choose App file'), {
      target: { files: [jsonFile('{')] },
    });
    expect(await screen.findByText('File is not valid JSON.')).toBeDefined();
    expect(state.calls.some((call) => call.url === '/api/apps/import/preview')).toBe(false);
    expect(screen.queryByRole('region', { name: 'App import preview' })).toBeNull();
  });

  it('identifies invalid fields in a malformed App definition', async () => {
    const state = stubPhase8Api();
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Import App' }));
    fireEvent.change(screen.getByLabelText('Choose App file'), {
      target: { files: [jsonFile({ version: 1, id: 'broken-app' }, 'broken.minkai-app.json')] },
    });
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('This App file is invalid:');
    expect(alert.textContent).toContain('name:');
    expect(alert.textContent).toContain('graph:');
    expect(state.calls.some((call) => call.url === '/api/apps/import/preview')).toBe(false);
  });

  it('exports the identical validated App definition', async () => {
    const state = stubPhase8Api();
    const createObjectURL = vi.fn(() => 'blob:app');
    const revokeObjectURL = vi.fn();
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: createObjectURL });
    Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: revokeObjectURL });
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: `Export ${APP.name}` }));
    await waitFor(() => expect(createObjectURL).toHaveBeenCalledOnce());
    expect(state.calls.filter((call) => call.url === `/api/apps/${APP.id}`)).toHaveLength(1);
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:app');
    click.mockRestore();
  });
});
