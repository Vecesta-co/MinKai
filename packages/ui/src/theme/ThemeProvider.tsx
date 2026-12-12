import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { applyPreference, loadPreference, savePreference } from './preference';
import { accentIds, isAccentId } from './registry';
import { ThemeError, type ThemeMode, type ThemePreference } from './types';

export interface ThemeContextValue {
  mode: ThemeMode;
  accent: string;
  accents: string[];
  setMode: (mode: ThemeMode) => void;
  setAccent: (accent: string) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export interface ThemeProviderProps {
  children: ReactNode;
  /** Injection points for tests; default to the live document. */
  storage?: Pick<Storage, 'getItem' | 'setItem'>;
  root?: HTMLElement;
}

export function ThemeProvider({ children, storage, root }: ThemeProviderProps) {
  const targetStorage = storage ?? window.localStorage;
  const targetRoot = root ?? document.documentElement;

  const [preference, setPreference] = useState<ThemePreference>(() =>
    loadPreference(targetStorage, isAccentId),
  );

  useEffect(() => {
    applyPreference(targetRoot, preference);
    savePreference(targetStorage, preference);
  }, [preference, targetRoot, targetStorage]);

  const setMode = useCallback((mode: ThemeMode) => {
    setPreference((current) => ({ ...current, mode }));
  }, []);

  const setAccent = useCallback((accent: string) => {
    if (!isAccentId(accent)) {
      throw new ThemeError(`Unknown accent: ${accent}`);
    }
    setPreference((current) => ({ ...current, accent }));
  }, []);

  const value = useMemo<ThemeContextValue>(
    () => ({
      mode: preference.mode,
      accent: preference.accent,
      accents: accentIds,
      setMode,
      setAccent,
    }),
    [preference, setMode, setAccent],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new ThemeError('useTheme must be used inside ThemeProvider');
  }
  return context;
}
