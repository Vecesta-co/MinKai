// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import axe from 'axe-core';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { MemoryRouter } from 'react-router';
import { ThemeProvider } from '@minkai/ui';
import App from '../src/App';
import { DevComponentsPage } from '../src/pages/dev-components';
import { stubDomApis } from './dom-setup';

stubDomApis();

beforeEach(() => {
  localStorage.clear();
});

afterEach(cleanup);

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
});