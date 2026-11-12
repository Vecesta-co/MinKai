import { ThemeError, type AccentTheme, type ColorPair } from './types';

export type ConcreteMode = 'light' | 'dark';

const HEX = /^#[0-9a-fA-F]{6}$/;

function channelToLinear(channel: number): number {
  const srgb = channel / 255;
  return srgb <= 0.04045 ? srgb / 12.92 : Math.pow((srgb + 0.055) / 1.055, 2.4);
}

export function relativeLuminance(hex: string): number {
  if (!HEX.test(hex)) {
    throw new ThemeError(`Expected a #rrggbb color, got: ${hex}`);
  }
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return (
    0.2126 * channelToLinear(r) + 0.7152 * channelToLinear(g) + 0.0722 * channelToLinear(b)
  );
}

/** WCAG 2.x contrast ratio, from 1 (identical) to 21 (black on white). */
export function contrastRatio(a: string, b: string): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  const lighter = Math.max(la, lb);
  const darker = Math.min(la, lb);
  return (lighter + 0.05) / (darker + 0.05);
}

export interface ContrastCheck {
  label: string;
  foreground: string;
  background: string;
  ratio: number;
  minimum: number;
  pass: boolean;
}

function pick(tokens: Record<string, ColorPair>, name: string, mode: ConcreteMode): string {
  const pair = tokens[name];
  if (!pair) {
    throw new ThemeError(`Missing token for contrast check: --${name}`);
  }
  return pair[mode];
}

function check(
  label: string,
  tokens: Record<string, ColorPair>,
  fg: string,
  bg: string,
  mode: ConcreteMode,
  minimum: number,
): ContrastCheck {
  const foreground = pick(tokens, fg, mode);
  const background = pick(tokens, bg, mode);
  const ratio = contrastRatio(foreground, background);
  return {
    label,
    foreground,
    background,
    ratio,
    minimum,
    pass: ratio >= minimum,
  };
}

const AA_TEXT = 4.5;
const AA_NON_TEXT = 3;

/**
 * WCAG AA checks for one accent in one mode. Text pairs need 4.5:1
 * (WCAG 1.4.3); the focus ring against the page background needs 3:1
 * (WCAG 1.4.11 non-text contrast).
 */
export function checkThemeContrast(
  theme: AccentTheme,
  baseTokens: Record<string, ColorPair>,
  mode: ConcreteMode,
): ContrastCheck[] {
  const all = { ...baseTokens, ...theme.tokens };
  return [
    check('text', all, 'foreground', 'background', mode, AA_TEXT),
    check('muted text', all, 'muted-foreground', 'background', mode, AA_TEXT),
    check('muted text on muted', all, 'muted-foreground', 'muted', mode, AA_TEXT),
    check('secondary text', all, 'secondary-foreground', 'secondary', mode, AA_TEXT),
    check('card text', all, 'card-foreground', 'card', mode, AA_TEXT),
    check('destructive button', all, 'destructive-foreground', 'destructive', mode, AA_TEXT),
    check('primary button', all, 'primary-foreground', 'primary', mode, AA_TEXT),
    check('accent surface', all, 'accent-foreground', 'accent', mode, AA_TEXT),
    check('focus ring', all, 'ring', 'background', mode, AA_NON_TEXT),
  ];
}