// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { MemoryRouter } from 'react-router';
import { ThemeProvider } from '@minkai/ui';
import App from '../src/App';
import { markOnboarded } from '../src/lib/onboarding';
import { stubDomApis } from './dom-setup';

stubDomApis();

function renderApp(initialPath = '/') {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <ThemeProvider>
        <App />
      </ThemeProvider>
    </MemoryRouter>,
  );
}

function openPalette(): HTMLElement {
  fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
  return screen.getByPlaceholderText('Type a command or search…');
}

beforeEach(() => {
  localStorage.clear();
  // These cases exercise the returning-user shell; the first-run wizard is
  // covered separately, so skip it here to keep the palette/drawer assertions clean.
  markOnboarded();
  document.documentElement.removeAttribute('data-mode');
  document.documentElement.removeAttribute('data-accent');
});

afterEach(cleanup);

describe('app shell', () => {
  it('shows all seven sections in the sidebar', () => {
    renderApp();
    for (const label of [
      'Studio',
      'Canvas',
      'Apps',
      'Library',
      'Providers',
      'System',
      'Settings',
    ]) {
      expect(screen.getByRole('link', { name: label })).toBeDefined();
    }
  });

  it('opens the command palette with Ctrl+K and closes with Escape', async () => {
    renderApp();
    openPalette();
    expect(screen.getByRole('dialog', { name: 'Command palette' })).toBeDefined();
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByPlaceholderText('Type a command or search…')).toBeNull();
    });
  });

  it('navigates from the palette via keyboard only', async () => {
    renderApp();
    const input = openPalette();
    fireEvent.change(input, { target: { value: 'canvas' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    await waitFor(() => {
      expect(screen.getByText('No project selected')).toBeDefined();
    });
    expect(screen.getByRole('heading', { level: 1, name: 'Canvas' })).toBeDefined();
  });

  it('applies a theme action from the palette', async () => {
    renderApp();
    const input = openPalette();
    fireEvent.change(input, { target: { value: 'dark mode' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    await waitFor(() => {
      expect(document.documentElement.getAttribute('data-mode')).toBe('dark');
    });
    expect(localStorage.getItem('minkai.theme')).toContain('"mode":"dark"');
  });

  it('collapses the sidebar and persists it across reload', () => {
    const first = renderApp();
    fireEvent.click(screen.getByRole('button', { name: 'Collapse sidebar' }));
    expect(localStorage.getItem('minkai.sidebar')).toBe('collapsed');
    first.unmount();

    renderApp();
    expect(screen.getByRole('button', { name: 'Expand sidebar' })).toBeDefined();
  });

  it('switches mode and accent from the top bar controls', () => {
    renderApp();
    fireEvent.click(screen.getByRole('button', { name: 'Dark mode' }));
    fireEvent.click(screen.getByRole('button', { name: 'ocean accent' }));
    expect(document.documentElement.getAttribute('data-mode')).toBe('dark');
    expect(document.documentElement.getAttribute('data-accent')).toBe('ocean');
  });

  it('opens and closes the mobile drawer with focus management', async () => {
    renderApp();
    fireEvent.click(screen.getByRole('button', { name: 'Open navigation' }));
    const drawer = screen.getByRole('dialog', { name: 'Navigation' });
    expect(drawer).toBeDefined();
    await waitFor(() => {
      expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Close navigation' }));
    });
    fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Navigation' })).toBeNull();
    });
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Open navigation' }));
  });
});
