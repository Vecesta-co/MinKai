import { describe, expect, it } from 'vitest';
import { accentIds, accentThemes, getAccentTheme, isAccentId } from '../src/theme/registry';
import { DEFAULT_ACCENT, REQUIRED_ACCENT_TOKENS, ThemeError } from '../src/theme/types';

describe('accent registry (real theme files)', () => {
  it('contains exactly the six shipped accents, no duplicates', () => {
    expect(accentIds).toEqual(['gold', 'minkai-green', 'mono', 'ocean', 'pink', 'violet']);
    expect(new Set(accentIds).size).toBe(accentIds.length);
  });

  it('defines every required token in both modes for every theme', () => {
    for (const theme of accentThemes) {
      for (const token of REQUIRED_ACCENT_TOKENS) {
        const pair = theme.tokens[token];
        expect(pair, `${theme.id} --${token}`).toBeDefined();
        expect(pair?.light).toMatch(/^#[0-9a-f]{6}$/);
        expect(pair?.dark).toMatch(/^#[0-9a-f]{6}$/);
      }
    }
  });

  it('includes the default accent', () => {
    expect(isAccentId(DEFAULT_ACCENT)).toBe(true);
    expect(isAccentId('not-a-theme')).toBe(false);
  });

  it('looks up themes by id and rejects unknown ids', () => {
    expect(getAccentTheme('ocean').id).toBe('ocean');
    expect(() => getAccentTheme('nope')).toThrow(ThemeError);
  });
});
