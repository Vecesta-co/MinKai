import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { THEME_STORAGE_KEY } from '../src/theme/preference';
import { ThemeProvider, useTheme, type ThemeContextValue } from '../src/theme/ThemeProvider';
import { ThemeError } from '../src/theme/types';

afterEach(cleanup);

function fakeStorage(initial?: string) {
  const map = new Map<string, string>();
  if (initial !== undefined) map.set(THEME_STORAGE_KEY, initial);
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
    dump: () => map.get(THEME_STORAGE_KEY),
  };
}

function Probe() {
  const { mode, accent, accents, setMode, setAccent } = useTheme();
  return (
    <div>
      <output data-testid="state">{`${mode}/${accent}`}</output>
      <output data-testid="accents">{accents.join(',')}</output>
      <button onClick={() => setMode('dark')}>go dark</button>
      <button onClick={() => setMode('light')}>go light</button>
      <button onClick={() => setAccent('ocean')}>go ocean</button>
    </div>
  );
}

function setup(initial?: string) {
  const storage = fakeStorage(initial);
  const root = document.createElement('div');
  const view = render(
    <ThemeProvider storage={storage} root={root}>
      <Probe />
    </ThemeProvider>,
  );
  return { storage, root, view };
}

describe('ThemeProvider', () => {
  it('applies defaults on first run and lists every accent', () => {
    const { root } = setup();
    expect(root.getAttribute('data-mode')).toBe('system');
    expect(root.getAttribute('data-accent')).toBe('minkai-green');
    expect(screen.getByTestId('accents').textContent).toBe(
      'gold,minkai-green,mono,ocean,pink,violet',
    );
  });

  it('persists mode and accent changes to attributes and storage', () => {
    const { root, storage } = setup();
    act(() => screen.getByText('go dark').click());
    act(() => screen.getByText('go ocean').click());
    expect(root.getAttribute('data-mode')).toBe('dark');
    expect(root.getAttribute('data-accent')).toBe('ocean');
    expect(storage.dump()).toBe('{"mode":"dark","accent":"ocean"}');
    expect(screen.getByTestId('state').textContent).toBe('dark/ocean');
  });

  it('restores the saved preference on remount (reload simulation)', () => {
    const first = setup();
    act(() => screen.getByText('go dark').click());
    act(() => screen.getByText('go ocean').click());
    const saved = first.storage.dump();
    first.view.unmount();

    const second = setup(saved);
    expect(second.root.getAttribute('data-mode')).toBe('dark');
    expect(second.root.getAttribute('data-accent')).toBe('ocean');
    expect(screen.getByTestId('state').textContent).toBe('dark/ocean');
  });

  it('rejects unknown accents with a typed error', () => {
    let captured: ThemeContextValue | null = null;
    function CaptureProbe() {
      captured = useTheme();
      return null;
    }
    const storage = fakeStorage();
    const root = document.createElement('div');
    render(
      <ThemeProvider storage={storage} root={root}>
        <CaptureProbe />
      </ThemeProvider>,
    );
    expect(() => captured!.setAccent('nope')).toThrow(ThemeError);
  });

  it('useTheme outside a provider throws', () => {
    function Orphan() {
      useTheme();
      return null;
    }
    expect(() => render(<Orphan />)).toThrow(ThemeError);
  });
});
