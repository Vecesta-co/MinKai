import {
  REQUIRED_ACCENT_TOKENS,
  ThemeError,
  type AccentTheme,
  type ColorPair,
} from './types';

const LIGHT_DARK = /^light-dark\(\s*(#[0-9a-fA-F]{6})\s*,\s*(#[0-9a-fA-F]{6})\s*\)$/;
const DECLARATION = /--([a-z0-9-]+)\s*:\s*([^;{}]+);/g;

export function parseColorPair(value: string): ColorPair | null {
  const match = LIGHT_DARK.exec(value.trim());
  if (!match) return null;
  const [, light, dark] = match;
  if (!light || !dark) return null;
  return { light: light.toLowerCase(), dark: dark.toLowerCase() };
}

/** Extract every `--token: light-dark(#light, #dark)` declaration from CSS text. */
export function parseTokenPairs(css: string): Record<string, ColorPair> {
  const tokens: Record<string, ColorPair> = {};
  for (const match of css.matchAll(DECLARATION)) {
    const [, name, value] = match;
    if (!name || !value) continue;
    const pair = parseColorPair(value);
    if (!pair) continue;
    if (tokens[name]) {
      throw new ThemeError(`Duplicate token declaration: --${name}`);
    }
    tokens[name] = pair;
  }
  return tokens;
}

export function buildTheme(id: string, css: string): AccentTheme {
  const tokens = parseTokenPairs(css);
  const missing = REQUIRED_ACCENT_TOKENS.filter((token) => !tokens[token]);
  if (missing.length > 0) {
    throw new ThemeError(`Theme "${id}" is missing tokens: ${missing.join(', ')}`);
  }
  return { id, tokens };
}

export interface ThemeFile {
  id: string;
  css: string;
}

/** Build the accent registry from raw theme files; rejects duplicate ids. */
export function buildRegistry(files: ThemeFile[]): AccentTheme[] {
  const seen = new Set<string>();
  const themes: AccentTheme[] = [];
  for (const file of files) {
    if (seen.has(file.id)) {
      throw new ThemeError(`Duplicate theme id: ${file.id}`);
    }
    seen.add(file.id);
    themes.push(buildTheme(file.id, file.css));
  }
  return themes.sort((a, b) => a.id.localeCompare(b.id));
}