import { buildRegistry } from './parse';
import { DEFAULT_ACCENT, ThemeError, type AccentTheme } from './types';

// Side-effect import: Vite injects every theme stylesheet. Adding a theme is
// exactly one new file in ../../themes — no registration code to edit.
import.meta.glob('../../themes/*.css', { eager: true });

const rawThemes = import.meta.glob<string>('../../themes/*.css', {
  eager: true,
  query: '?raw',
  import: 'default',
});

function idFromPath(path: string): string {
  const file = path.split('/').pop();
  if (!file || !file.endsWith('.css')) {
    throw new ThemeError(`Unexpected theme path: ${path}`);
  }
  return file.slice(0, -'.css'.length);
}

export const accentThemes: AccentTheme[] = buildRegistry(
  Object.entries(rawThemes).map(([path, css]) => ({ id: idFromPath(path), css })),
);

export const accentIds: string[] = accentThemes.map((theme) => theme.id);

export function isAccentId(value: string): boolean {
  return accentIds.includes(value);
}

export function getAccentTheme(id: string): AccentTheme {
  const theme = accentThemes.find((candidate) => candidate.id === id);
  if (!theme) {
    throw new ThemeError(`Unknown accent: ${id}`);
  }
  return theme;
}

export { DEFAULT_ACCENT };
