// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import axe from 'axe-core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router';
import { ThemeProvider } from '@minkai/ui';
import App from '../src/App';
import { DevComponentsPage } from '../src/pages/dev-components';
import { SystemPage } from '../src/pages/system';
import { stubDomApis } from './dom-setup';

stubDomApis();

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

// jsdom cannot compute rendered colors, so axe reports color-contrast as
// "incomplete" rather than a violation; the pnpm contrast script is the gate
// for WCAG AA color pairs.
describe('axe accessibility', () => {
  it('component gallery has no violations', async () => {
    const { container } = render(
      <ThemeProvider>
        <main aria-label="Component gallery">
          <DevComponentsPage />
        </main>
      </ThemeProvider>,
    );
    const results = await axe.run(container);
    expect(results.violations).toEqual([]);
  }, 60_000);

  it('app shell has no violations', async () => {
    const { container } = render(
      <MemoryRouter initialEntries={['/']}>
        <ThemeProvider>
          <App />
        </ThemeProvider>
      </MemoryRouter>,
    );
    const results = await axe.run(container);
    expect(results.violations).toEqual([]);
  }, 30_000);

  it('open command palette has no violations', async () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <ThemeProvider>
          <App />
        </ThemeProvider>
      </MemoryRouter>,
    );
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    await screen.findByPlaceholderText('Type a command or search…');
    // The palette renders in a portal on document.body, outside the container.
    const results = await axe.run(document.body);
    expect(results.violations).toEqual([]);
  }, 30_000);

  it('system page has no violations', async () => {
    const profile = {
      cpu: { model: 'Test CPU', vendor: 'TestVendor', physicalCores: 8, threads: 16, arch: 'x64' },
      memory: { totalGb: 16, freeGb: 8 },
      gpus: [
        {
          vendor: 'nvidia',
          name: 'Test GPU',
          vramTotalGb: 8,
          vramFreeGb: 7,
          driver: '550.54.14',
          backend: 'cuda',
          unifiedMemory: false,
          source: 'nvidia-smi',
        },
      ],
      disk: { modelsDirFreeGb: 100 },
      os: { platform: 'win32', release: '10.0.26300' },
      tier: 'mid',
      warnings: ['Example warning for the accessibility scan.'],
    };
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        const data = url === '/api/system/profile' ? profile : {};
        return new Response(JSON.stringify(data), { headers: { 'content-type': 'application/json' } });
      }),
    );
    const { container } = render(
      <ThemeProvider>
        <SystemPage />
      </ThemeProvider>,
    );
    await screen.findByRole('heading', { name: 'This machine' });
    await screen.findByLabelText('Total RAM (GB)');
    const results = await axe.run(container);
    expect(results.violations).toEqual([]);
  }, 30_000);
});