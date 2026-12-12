export const THEME_MODES = ['light', 'dark', 'system'] as const;
export type ThemeMode = (typeof THEME_MODES)[number];

export const DEFAULT_MODE: ThemeMode = 'system';
export const DEFAULT_ACCENT = 'minkai-green';

export const REQUIRED_ACCENT_TOKENS = [
  'primary',
  'primary-foreground',
  'accent',
  'accent-foreground',
  'ring',
  'chart-1',
  'chart-2',
  'chart-3',
  'chart-4',
  'chart-5',
] as const;

export interface ColorPair {
  light: string;
  dark: string;
}

export interface AccentTheme {
  id: string;
  tokens: Record<string, ColorPair>;
}

export interface ThemePreference {
  mode: ThemeMode;
  accent: string;
}

export class ThemeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ThemeError';
  }
}
