import { useEffect, useRef } from 'react';

export interface CanvasShortcutActions {
  undo: () => boolean;
  redo: () => boolean;
  copy: () => boolean;
  paste: () => boolean;
  selectAll: () => void;
  deleteSelection: () => boolean;
  save: () => void;
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  return (
    target.tagName === 'INPUT' ||
    target.tagName === 'TEXTAREA' ||
    target.tagName === 'SELECT'
  );
}

function isModifier(event: KeyboardEvent): boolean {
  return event.metaKey || event.ctrlKey;
}

// One window-level handler keeps the bindings in a single table. Space+drag pan
// is intentionally absent: React Flow owns panOnDrag and its keyboard handling,
// so duplicating it here would fight the viewport.
export function useCanvasShortcuts(actions: CanvasShortcutActions): void {
  const actionsRef = useRef(actions);
  actionsRef.current = actions;

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.defaultPrevented || event.isComposing) return;
      if (event.altKey || isEditableTarget(event.target)) return;

      const current = actionsRef.current;
      const key = event.key.toLowerCase();
      const modifier = isModifier(event);

      if (modifier && key === 'z') {
        event.preventDefault();
        if (event.shiftKey) current.redo();
        else current.undo();
        return;
      }
      if (modifier && key === 'c') {
        event.preventDefault();
        current.copy();
        return;
      }
      if (modifier && key === 'v') {
        event.preventDefault();
        current.paste();
        return;
      }
      if (modifier && key === 'a') {
        event.preventDefault();
        current.selectAll();
        return;
      }
      if (modifier && key === 's') {
        event.preventDefault();
        current.save();
        return;
      }
      if (event.key === 'Delete' || event.key === 'Backspace') {
        event.preventDefault();
        current.deleteSelection();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
}
