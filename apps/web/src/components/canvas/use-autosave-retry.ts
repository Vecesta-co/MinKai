import { useCallback, useEffect, useMemo, useRef } from 'react';

export interface AutosaveRetryOptions {
  debounceMs: number;
  retryDelayMs: number;
}

export interface AutosaveRetryController {
  clear: () => void;
  hasTimer: () => boolean;
  schedule: (task: () => void) => void;
  takeRetry: (task: () => void) => boolean;
  reset: () => void;
}

// Owns the two timers an autosave needs: the debounce that batches edits, and
// the single delayed retry after a transient failure. Keeping them separate
// from the save state machine makes the save path read as plain transitions.
export function useAutosaveRetry({
  debounceMs,
  retryDelayMs,
}: AutosaveRetryOptions): AutosaveRetryController {
  const timerRef = useRef<number | null>(null);
  const attemptedRef = useRef(false);

  const clear = useCallback((): void => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  useEffect(() => clear, [clear]);

  const schedule = useCallback(
    (task: () => void): void => {
      clear();
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null;
        task();
      }, debounceMs);
    },
    [clear, debounceMs],
  );

  // Returns false when this failure has already used its one automatic retry,
  // so the caller can surface the error instead of scheduling again.
  const takeRetry = useCallback(
    (task: () => void): boolean => {
      if (attemptedRef.current) return false;
      attemptedRef.current = true;
      clear();
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null;
        task();
      }, retryDelayMs);
      return true;
    },
    [clear, retryDelayMs],
  );

  const hasTimer = useCallback((): boolean => timerRef.current !== null, []);
  const reset = useCallback((): void => {
    attemptedRef.current = false;
  }, []);

  return useMemo(
    () => ({ clear, hasTimer, reset, schedule, takeRetry }),
    [clear, hasTimer, reset, schedule, takeRetry],
  );
}
