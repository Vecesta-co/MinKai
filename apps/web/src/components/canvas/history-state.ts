// Undo/redo is a pure value stack so the editor can hydrate it from, and
// snapshot it to, any immutable document. It owns no React state: callers keep
// the current value and pass it in, which makes drag coalescing and test resets
// explicit rather than implicit in an effect.

export const HISTORY_LIMIT = 100;

export interface HistoryState<T> {
  baseline: T;
  past: readonly T[];
  future: readonly T[];
}

export function reset<T>(baseline: T): HistoryState<T> {
  return { baseline, past: [], future: [] };
}

export function createHistory<T>(baseline: T): HistoryState<T> {
  return reset(baseline);
}

/** Record the document as it was before a committed change. */
export function push<T>(
  history: HistoryState<T>,
  previous: T,
  limit: number = HISTORY_LIMIT,
): HistoryState<T> {
  const past = [...history.past, previous];
  return {
    baseline: history.baseline,
    past: past.length > limit ? past.slice(past.length - limit) : past,
    future: [],
  };
}

export function canUndo<T>(history: HistoryState<T>): boolean {
  return history.past.length > 0;
}

export function canRedo<T>(history: HistoryState<T>): boolean {
  return history.future.length > 0;
}

export interface HistoryMove<T> {
  history: HistoryState<T>;
  value: T;
}

export function undo<T>(history: HistoryState<T>, current: T): HistoryMove<T> | null {
  const value = history.past.at(-1);
  if (value === undefined) return null;
  return {
    value,
    history: {
      baseline: history.baseline,
      past: history.past.slice(0, -1),
      future: [current, ...history.future],
    },
  };
}

export function redo<T>(history: HistoryState<T>, current: T): HistoryMove<T> | null {
  const value = history.future[0];
  if (value === undefined) return null;
  return {
    value,
    history: {
      baseline: history.baseline,
      past: [...history.past, current],
      future: history.future.slice(1),
    },
  };
}
