// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { applyTheme } from '../src/theme-bootstrap.js';

describe('pre-paint theme bootstrap (external module)', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute('data-mode');
    document.documentElement.removeAttribute('data-accent');
  });

  it('defaults to system + minkai-green with empty storage', () => {
    applyTheme();
    expect(document.documentElement.getAttribute('data-mode')).toBe('system');
    expect(document.documentElement.getAttribute('data-accent')).toBe('minkai-green');
  });

  it('applies the saved mode and accent synchronously', () => {
    localStorage.setItem('minkai.theme', '{"mode":"dark","accent":"violet"}');
    applyTheme();
    expect(document.documentElement.getAttribute('data-mode')).toBe('dark');
    expect(document.documentElement.getAttribute('data-accent')).toBe('violet');
  });

  it('survives corrupted storage', () => {
    localStorage.setItem('minkai.theme', '{oops');
    applyTheme();
    expect(document.documentElement.getAttribute('data-mode')).toBe('system');
    expect(document.documentElement.getAttribute('data-accent')).toBe('minkai-green');
  });

  it('ignores an invalid mode but keeps a valid accent', () => {
    localStorage.setItem('minkai.theme', '{"mode":"neon","accent":"pink"}');
    applyTheme();
    expect(document.documentElement.getAttribute('data-mode')).toBe('system');
    expect(document.documentElement.getAttribute('data-accent')).toBe('pink');
  });

  it('rejects accent values that are not safe slugs', () => {
    localStorage.setItem('minkai.theme', '{"mode":"light","accent":"\\" onload=\\"alert(1)"}');
    applyTheme();
    expect(document.documentElement.getAttribute('data-accent')).toBe('minkai-green');
  });
});
