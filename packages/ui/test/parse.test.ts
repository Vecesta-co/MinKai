import { describe, expect, it } from 'vitest';
import { buildRegistry, buildTheme, parseColorPair, parseTokenPairs } from '../src/theme/parse';
import { ThemeError } from '../src/theme/types';

const VALID_CSS = `
[data-accent='test'] {
  --primary: light-dark(#111111, #eeeeee);
  --primary-foreground: light-dark(#ffffff, #000000);
  --accent: light-dark(#f0f0f0, #202020);
  --accent-foreground: light-dark(#101010, #e0e0e0);
  --ring: light-dark(#111111, #eeeeee);
  --chart-1: light-dark(#111111, #eeeeee);
  --chart-2: light-dark(#222222, #dddddd);
  --chart-3: light-dark(#333333, #cccccc);
  --chart-4: light-dark(#444444, #bbbbbb);
  --chart-5: light-dark(#555555, #aaaaaa);
}
`;

describe('parseColorPair', () => {
  it('parses a light-dark pair and lowercases hex', () => {
    expect(parseColorPair('light-dark(#AABBCC, #112233)')).toEqual({
      light: '#aabbcc',
      dark: '#112233',
    });
  });

  it('rejects values that are not light-dark hex pairs', () => {
    expect(parseColorPair('#ffffff')).toBeNull();
    expect(parseColorPair('light-dark(red, blue)')).toBeNull();
    expect(parseColorPair('light-dark(#fff, #000)')).toBeNull();
    expect(parseColorPair('var(--other)')).toBeNull();
  });
});

describe('parseTokenPairs', () => {
  it('extracts only light-dark declarations', () => {
    const tokens = parseTokenPairs(
      ':root { --radius: 0.5rem; --primary: light-dark(#111111, #eeeeee); }',
    );
    expect(tokens).toEqual({ primary: { light: '#111111', dark: '#eeeeee' } });
  });

  it('throws on duplicate token declarations', () => {
    const css =
      '--primary: light-dark(#111111, #eeeeee); --primary: light-dark(#222222, #dddddd);';
    expect(() => parseTokenPairs(css)).toThrow(ThemeError);
  });
});

describe('buildTheme', () => {
  it('builds a theme with all required tokens', () => {
    const theme = buildTheme('test', VALID_CSS);
    expect(theme.id).toBe('test');
    expect(Object.keys(theme.tokens)).toHaveLength(10);
  });

  it('names every missing token', () => {
    const css = VALID_CSS.replace(/--chart-5:[^;]+;/, '').replace(/--ring:[^;]+;/, '');
    expect(() => buildTheme('broken', css)).toThrow('ring, chart-5');
  });
});

describe('buildRegistry', () => {
  it('rejects duplicate theme ids', () => {
    const file = { id: 'dup', css: VALID_CSS };
    expect(() => buildRegistry([file, file])).toThrow('Duplicate theme id: dup');
  });

  it('sorts themes by id', () => {
    const themes = buildRegistry([
      { id: 'zeta', css: VALID_CSS },
      { id: 'alpha', css: VALID_CSS },
    ]);
    expect(themes.map((theme) => theme.id)).toEqual(['alpha', 'zeta']);
  });
});