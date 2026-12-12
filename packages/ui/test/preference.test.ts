import { describe, expect, it } from 'vitest';
import {
  applyPreference,
  loadPreference,
  parsePreference,
  savePreference,
  THEME_STORAGE_KEY,
} from '../src/theme/preference';
import { isAccentId } from '../src/theme/registry';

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

describe('parsePreference', () => {
  it('returns defaults for missing storage', () => {
    expect(parsePreference(null, isAccentId)).toEqual({
      mode: 'system',
      accent: 'minkai-green',
    });
  });

  it('returns defaults for corrupted JSON', () => {
    expect(parsePreference('{not json', isAccentId)).toEqual({
      mode: 'system',
      accent: 'minkai-green',
    });
  });

  it('returns defaults for invalid shapes', () => {
    expect(parsePreference('{"mode":"neon","accent":"pink"}', isAccentId).mode).toBe('system');
    expect(parsePreference('{"mode":"dark"}', isAccentId).mode).toBe('system');
    expect(parsePreference('42', isAccentId).mode).toBe('system');
  });

  it('keeps a valid saved preference', () => {
    expect(parsePreference('{"mode":"dark","accent":"ocean"}', isAccentId)).toEqual({
      mode: 'dark',
      accent: 'ocean',
    });
  });

  it('falls back to the default accent when the saved one no longer exists', () => {
    expect(parsePreference('{"mode":"light","accent":"retired"}', isAccentId)).toEqual({
      mode: 'light',
      accent: 'minkai-green',
    });
  });
});

describe('storage round-trip', () => {
  it('saves and loads the same preference', () => {
    const storage = fakeStorage();
    savePreference(storage, { mode: 'dark', accent: 'violet' });
    expect(loadPreference(storage, isAccentId)).toEqual({ mode: 'dark', accent: 'violet' });
    expect(storage.dump()).toBe('{"mode":"dark","accent":"violet"}');
  });

  it('applies attributes to the root element', () => {
    const root = document.createElement('html');
    applyPreference(root, { mode: 'light', accent: 'gold' });
    expect(root.getAttribute('data-mode')).toBe('light');
    expect(root.getAttribute('data-accent')).toBe('gold');
  });
});
