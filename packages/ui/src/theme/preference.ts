import { z } from 'zod';
import { DEFAULT_ACCENT, DEFAULT_MODE, THEME_MODES, type ThemePreference } from './types';

export const THEME_STORAGE_KEY = 'minkai.theme';

const ACCENT_SLUG = /^[a-z][a-z0-9-]*$/;

const preferenceSchema = z.object({
  mode: z.enum(THEME_MODES),
  accent: z.string().regex(ACCENT_SLUG),
});

const FALLBACK: ThemePreference = { mode: DEFAULT_MODE, accent: DEFAULT_ACCENT };

/** Validate persisted JSON; anything malformed falls back to defaults. */
export function parsePreference(
  raw: string | null,
  isAccent: (id: string) => boolean,
): ThemePreference {
  if (raw === null) return FALLBACK;
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return FALLBACK;
  }
  const result = preferenceSchema.safeParse(json);
  if (!result.success) return FALLBACK;
  const accent = isAccent(result.data.accent) ? result.data.accent : DEFAULT_ACCENT;
  return { mode: result.data.mode, accent };
}

export function loadPreference(
  storage: Pick<Storage, 'getItem'>,
  isAccent: (id: string) => boolean,
): ThemePreference {
  return parsePreference(storage.getItem(THEME_STORAGE_KEY), isAccent);
}

export function savePreference(
  storage: Pick<Storage, 'setItem'>,
  preference: ThemePreference,
): void {
  storage.setItem(THEME_STORAGE_KEY, JSON.stringify(preference));
}

export function applyPreference(root: HTMLElement, preference: ThemePreference): void {
  root.setAttribute('data-mode', preference.mode);
  root.setAttribute('data-accent', preference.accent);
}
