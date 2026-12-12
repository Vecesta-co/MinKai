// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, useLocation } from 'react-router';
import { ThemeProvider } from '@minkai/ui';
import { LibraryPage } from '../src/pages/library';
import { APP, PRESET, jsonFile, stubPhase8Api } from './fixtures/phase8';
import { stubDomApis } from './dom-setup';

stubDomApis();

function CurrentLocation() {
  const location = useLocation();
  return (
    <output aria-label="Current location">
      {location.pathname}
      {location.search}
    </output>
  );
}

function renderPage() {
  return render(
    <ThemeProvider>
      <MemoryRouter initialEntries={['/library']}>
        <LibraryPage />
        <CurrentLocation />
      </MemoryRouter>
    </ThemeProvider>,
  );
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('Library page', () => {
  it('loads and searches Apps, presets, projects and assets together', async () => {
    stubPhase8Api();
    renderPage();
    expect(await screen.findByRole('heading', { name: APP.name })).toBeDefined();
    expect(screen.getByRole('heading', { name: PRESET.name })).toBeDefined();
    expect(screen.getByRole('heading', { name: 'Harbor Project' })).toBeDefined();
    expect(screen.getByText('Harbor at dusk', { selector: 'article p' })).toBeDefined();
    fireEvent.change(screen.getByRole('textbox', { name: 'Search Library' }), {
      target: { value: 'Harbor' },
    });
    expect(screen.queryByRole('heading', { name: APP.name })).toBeNull();
    expect(screen.getByRole('heading', { name: PRESET.name })).toBeDefined();
    expect(screen.getByRole('heading', { name: 'Harbor Project' })).toBeDefined();
    expect(screen.getByText('Harbor at dusk', { selector: 'article p' })).toBeDefined();
  });

  it('favorites a preset and restores it in Studio', async () => {
    const state = stubPhase8Api();
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: `Favorite ${PRESET.name}` }));
    await screen.findByRole('button', { name: `Unfavorite ${PRESET.name}` });
    expect(state.calls.find((call) => call.url === '/api/presets/p1/favorite')?.body).toEqual({
      favorite: true,
    });
    fireEvent.click(screen.getByRole('button', { name: 'Use in Studio' }));
    expect(screen.getByLabelText('Current location').textContent).toBe('/?preset=p1');
  });

  it('deletes a preset after confirmation', async () => {
    const state = stubPhase8Api();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: `Delete ${PRESET.name}` }));
    await waitFor(() => expect(screen.queryByRole('heading', { name: PRESET.name })).toBeNull());
    expect(
      state.calls.some((call) => call.url === '/api/presets/p1' && call.method === 'DELETE'),
    ).toBe(true);
  });

  it('exports visible presets and imports a validated preset file', async () => {
    const state = stubPhase8Api();
    const createObjectURL = vi.fn(() => 'blob:presets');
    const revokeObjectURL = vi.fn();
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: createObjectURL });
    Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: revokeObjectURL });
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    renderPage();
    const presets = await screen.findByRole('region', { name: 'Presets' });
    fireEvent.click(within(presets).getByRole('button', { name: 'Export' }));
    await waitFor(() => expect(createObjectURL).toHaveBeenCalledOnce());
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:presets');
    fireEvent.change(within(presets).getByLabelText('Import'), {
      target: { files: [jsonFile({ version: 1, presets: [PRESET] }, 'minkai-presets.json')] },
    });
    await waitFor(() =>
      expect(
        state.calls.some((call) => call.url === '/api/presets/import' && call.method === 'POST'),
      ).toBe(true),
    );
    expect(
      state.calls.find((call) => call.url === '/api/presets/import')?.headers['x-session-token'],
    ).toBe('test-token');
  });

  it('rejects malformed preset imports before the API', async () => {
    const state = stubPhase8Api();
    renderPage();
    const presets = await screen.findByRole('region', { name: 'Presets' });
    fireEvent.change(within(presets).getByLabelText('Import'), {
      target: { files: [jsonFile('{', 'minkai-presets.json')] },
    });
    expect(await screen.findByText('File is not valid JSON.')).toBeDefined();
    expect(state.calls.some((call) => call.url === '/api/presets/import')).toBe(false);
  });

  it('opens a project in Canvas and exposes duplicate, export and delete actions', async () => {
    const state = stubPhase8Api();
    const createObjectURL = vi.fn(() => 'blob:project');
    const revokeObjectURL = vi.fn();
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: createObjectURL });
    Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: revokeObjectURL });
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Open in Canvas' }));
    expect(screen.getByLabelText('Current location').textContent).toBe('/canvas?project=project-1');

    fireEvent.click(screen.getByRole('button', { name: 'Duplicate Harbor Project' }));
    await screen.findByRole('heading', { name: 'Harbor Project (copy)' });
    expect(
      state.calls.some(
        (call) => call.url === '/api/projects/project-1/duplicate' && call.method === 'POST',
      ),
    ).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Export Harbor Project' }));
    await waitFor(() => expect(createObjectURL).toHaveBeenCalledOnce());
    expect(
      state.calls.some(
        (call) => call.url === '/api/projects/project-1/export' && call.method === 'GET',
      ),
    ).toBe(true);
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:project');

    fireEvent.click(screen.getByRole('button', { name: 'Delete Harbor Project' }));
    await waitFor(() =>
      expect(screen.queryByRole('heading', { name: 'Harbor Project' })).toBeNull(),
    );
    expect(
      state.calls.some(
        (call) => call.url === '/api/projects/project-1' && call.method === 'DELETE',
      ),
    ).toBe(true);
  });

  it('favorites and deletes assets', async () => {
    const state = stubPhase8Api();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Favorite asset a1' }));
    await screen.findByRole('button', { name: 'Unfavorite asset a1' });
    expect(state.calls.find((call) => call.url === '/api/assets/a1/favorite')?.body).toEqual({
      favorite: true,
    });
    fireEvent.click(screen.getByRole('button', { name: 'Delete asset a1' }));
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Delete asset a1' })).toBeNull(),
    );
    expect(
      state.calls.some((call) => call.url === '/api/assets/a1' && call.method === 'DELETE'),
    ).toBe(true);
  });
});
