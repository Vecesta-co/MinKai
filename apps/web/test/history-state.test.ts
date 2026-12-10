import { describe, expect, it } from 'vitest';
import {
  HISTORY_LIMIT,
  canRedo,
  canUndo,
  createHistory,
  push,
  redo,
  reset,
  undo,
} from '../src/components/canvas/history-state';

describe('history-state', () => {
  it('resets to a baseline with empty stacks', () => {
    const history = reset('baseline');
    expect(history.baseline).toBe('baseline');
    expect(history.past).toEqual([]);
    expect(history.future).toEqual([]);
    expect(canUndo(history)).toBe(false);
    expect(canRedo(history)).toBe(false);
  });

  it('pushes the previous value, undoes it, and redoes the current value', () => {
    let history = createHistory('a');
    history = push(history, 'a');
    history = push(history, 'b');

    expect(history.past).toEqual(['a', 'b']);

    const undone = undo(history, 'c');
    expect(undone?.value).toBe('b');
    expect(canRedo(undone?.history ?? history)).toBe(true);

    const redone = redo(undone?.history ?? history, 'b');
    expect(redone?.value).toBe('c');
  });

  it('returns null when there is nothing to undo or redo', () => {
    const history = createHistory('only');
    expect(undo(history, 'only')).toBeNull();
    expect(redo(history, 'only')).toBeNull();
  });

  it('clears the redo branch when a new change is pushed', () => {
    let history = createHistory('a');
    history = push(history, 'a');
    history = push(history, 'b');

    const undone = undo(history, 'c');
    expect(undone).not.toBeNull();
    history = push(undone?.history ?? history, 'b');
    expect(canRedo(history)).toBe(false);
  });

  it('bounds the stack and drops the oldest entries', () => {
    let history = createHistory(0);
    for (let value = 1; value <= HISTORY_LIMIT + 5; value += 1) {
      history = push(history, value);
    }
    expect(history.past).toHaveLength(HISTORY_LIMIT);
    expect(history.past[0]).toBe(6);
    expect(history.past.at(-1)).toBe(HISTORY_LIMIT + 5);
  });

  it('does not mutate the input state', () => {
    const original = createHistory('a');
    const next = push(original, 'b');
    expect(original.past).toEqual([]);
    expect(next.past).toEqual(['b']);
  });
});
