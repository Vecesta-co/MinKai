// @vitest-environment jsdom
import { cleanup, fireEvent, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  useCanvasShortcuts,
  type CanvasShortcutActions,
} from '../src/components/canvas/use-canvas-shortcuts';

function setup(): CanvasShortcutActions {
  const actions: CanvasShortcutActions = {
    undo: vi.fn(() => true),
    redo: vi.fn(() => true),
    copy: vi.fn(() => true),
    paste: vi.fn(() => true),
    selectAll: vi.fn(),
    deleteSelection: vi.fn(() => true),
    save: vi.fn(),
  };
  renderHook(() => useCanvasShortcuts(actions));
  return actions;
}

afterEach(() => {
  cleanup();
  document.body.innerHTML = '';
});

describe('useCanvasShortcuts', () => {
  it('maps undo, redo, copy, paste, select-all, save, delete, and backspace', () => {
    const actions = setup();

    expect(fireEvent.keyDown(document, { key: 'z', ctrlKey: true })).toBe(false);
    expect(actions.undo).toHaveBeenCalledTimes(1);

    expect(fireEvent.keyDown(document, { key: 'Z', ctrlKey: true, shiftKey: true })).toBe(false);
    expect(actions.redo).toHaveBeenCalledTimes(1);

    expect(fireEvent.keyDown(document, { key: 'z', metaKey: true })).toBe(false);
    expect(actions.undo).toHaveBeenCalledTimes(2);

    expect(fireEvent.keyDown(document, { key: 'c', ctrlKey: true })).toBe(false);
    expect(actions.copy).toHaveBeenCalledTimes(1);

    expect(fireEvent.keyDown(document, { key: 'v', metaKey: true })).toBe(false);
    expect(actions.paste).toHaveBeenCalledTimes(1);

    expect(fireEvent.keyDown(document, { key: 'a', ctrlKey: true })).toBe(false);
    expect(actions.selectAll).toHaveBeenCalledTimes(1);

    expect(fireEvent.keyDown(document, { key: 's', ctrlKey: true })).toBe(false);
    expect(actions.save).toHaveBeenCalledTimes(1);

    expect(fireEvent.keyDown(document, { key: 'Delete' })).toBe(false);
    expect(actions.deleteSelection).toHaveBeenCalledTimes(1);

    expect(fireEvent.keyDown(document, { key: 'Backspace' })).toBe(false);
    expect(actions.deleteSelection).toHaveBeenCalledTimes(2);
  });

  it('leaves unknown combinations and plain keys to the browser', () => {
    const actions = setup();

    expect(fireEvent.keyDown(document, { key: 'u', ctrlKey: true })).toBe(true);
    expect(fireEvent.keyDown(document, { key: 'z', ctrlKey: true, altKey: true })).toBe(true);
    expect(fireEvent.keyDown(document, { key: ' ' })).toBe(true);
    expect(fireEvent.keyDown(document, { key: 'Escape' })).toBe(true);

    expect(actions.undo).not.toHaveBeenCalled();
    expect(actions.redo).not.toHaveBeenCalled();
    expect(actions.copy).not.toHaveBeenCalled();
    expect(actions.paste).not.toHaveBeenCalled();
    expect(actions.selectAll).not.toHaveBeenCalled();
    expect(actions.save).not.toHaveBeenCalled();
    expect(actions.deleteSelection).not.toHaveBeenCalled();
  });

  it('ignores input, textarea, select, and contenteditable targets', () => {
    const actions = setup();

    const input = document.createElement('input');
    const textarea = document.createElement('textarea');
    const select = document.createElement('select');
    const editable = document.createElement('div');
    Object.defineProperty(editable, 'isContentEditable', { value: true });
    document.body.append(input, textarea, select, editable);

    for (const target of [input, textarea, select, editable]) {
      expect(fireEvent.keyDown(target, { key: 'z', ctrlKey: true })).toBe(true);
      expect(fireEvent.keyDown(target, { key: 'Delete' })).toBe(true);
    }

    expect(actions.undo).not.toHaveBeenCalled();
    expect(actions.deleteSelection).not.toHaveBeenCalled();
  });

  it('ignores events another handler already consumed', () => {
    const actions = setup();
    const event = new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, cancelable: true });
    event.preventDefault();
    document.dispatchEvent(event);
    expect(actions.undo).not.toHaveBeenCalled();
  });
});
