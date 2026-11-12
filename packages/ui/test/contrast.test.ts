import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { checkThemeContrast, contrastRatio, relativeLuminance } from '../src/theme/contrast';
import { parseTokenPairs } from '../src/theme/parse';
import { accentThemes } from '../src/theme/registry';
import { ThemeError, type AccentTheme } from '../src/theme/types';

const packageRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const baseTokens = parseTokenPairs(
  readFileSync(join(packageRoot, 'styles', 'base.css'), 'utf8'),
);

describe('WCAG math', () => {
  it('matches known reference values', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(contrastRatio('#777777', '#777777')).toBeCloseTo(1, 5);
    expect(relativeLuminance('#ffffff')).toBeCloseTo(1, 5);
    expect(relativeLuminance('#000000')).toBeCloseTo(0, 5);
    // Symmetric in its arguments.
    expect(contrastRatio('#be185d', '#ffffff')).toBeCloseTo(
      contrastRatio('#ffffff', '#be185d'),
      10,
    );
  });

  it('rejects non-hex input', () => {
    expect(() => relativeLuminance('red')).toThrow(ThemeError);
  });
});

describe('contrast gate over shipped themes', () => {
  it('passes AA for every accent in both modes', () => {
    for (const theme of accentThemes) {
      for (const mode of ['light', 'dark'] as const) {
        const checks = checkThemeContrast(theme, baseTokens, mode);
        expect(checks.length).toBeGreaterThan(0);
        for (const result of checks) {
          expect(
            result.pass,
            `${theme.id}/${mode} ${result.label}: ${result.ratio.toFixed(2)}:1`,
          ).toBe(true);
        }
      }
    }
  });

  it('fails a theme whose primary button misses AA', () => {
    const lowContrast: AccentTheme = {
      id: 'bad',
      tokens: {
        ...accentThemes[0]!.tokens,
        primary: { light: '#cccccc', dark: '#333333' },
        'primary-foreground': { light: '#dddddd', dark: '#222222' },
      },
    };
    const light = checkThemeContrast(lowContrast, baseTokens, 'light');
    const button = light.find((result) => result.label === 'primary button');
    expect(button?.pass).toBe(false);
  });
});