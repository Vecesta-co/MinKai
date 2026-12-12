import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ProjectDocument } from '@minkai/shared';
import { toast } from '@minkai/ui';
import { ApiClientError } from '@/lib/api-http';
import type { ProjectApiClient } from '@/lib/api-projects';
import type { GraphRef } from './use-canvas-document';

export interface AutosaveOptions {
  api: Pick<ProjectApiClient, 'update'>;
  projectId: string;
  graphRef: GraphRef;
  isRunning: boolean;
  debounceMs?: number;
  retryDelayMs?: number;
}

export interface AutosaveControls {
  revision: number;
  dirty: boolean;
  saving: boolean;
  conflict: boolean;
  error: string | null;
  status: string;
  lastSavedAt: Date | null;
  markDirty: () => void;
  loaded: (project: ProjectDocument) => void;
  saveNow: () => void;
  retry: () => void;
}

interface SaveOptions {
  notify: boolean;
  force?: boolean;
  retry?: boolean;
}

const CONFLICT_TOAST = 'This project changed elsewhere — reload';

function messageFor(caught: unknown): string {
  return caught instanceof Error ? caught.message : 'Could not save this project.';
}

// Debounced autosave around the existing optimistic PUT + expectedRevision
// protocol. A 409 pauses all writes until the user reloads; a network failure
// retries exactly once before leaving a retry banner and the changes in memory.
//
// Invariant: a manual Save after a completed autosave confirms the existing
// revision instead of issuing another PUT. The graph is already persisted, so
// bumping the revision would create a no-op history entry and invalidate other
// clients for no change.
export function useAutosave({
  api,
  projectId,
  graphRef,
  isRunning,
  debounceMs = 750,
  retryDelayMs = 2000,
}: AutosaveOptions): AutosaveControls {
  const [revision, setRevision] = useState(0);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [conflict, setConflict] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastSavedAt, setLastSavedAt] = useState<Date | null>(null);

  const revisionRef = useRef(0);
  const dirtyRef = useRef(false);
  const savingRef = useRef(false);
  const conflictRef = useRef(false);
  const errorRef = useRef<string | null>(null);
  const lastSavedRef = useRef<Date | null>(null);
  const runningRef = useRef(isRunning);
  const mountedRef = useRef(true);
  const readyRef = useRef(false);
  const timerRef = useRef<number | null>(null);
  const queuedRef = useRef(false);
  const notifyQueuedRef = useRef(false);
  const retryAttemptedRef = useRef(false);

  const clearTimer = useCallback((): void => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const performSave = useCallback(
    async ({ notify, force = false, retry = false }: SaveOptions): Promise<void> => {
      // Until a GET has hydrated the project, graphRef is an empty placeholder;
      // saving it would overwrite the stored graph with an empty document.
      if (!readyRef.current) return;
      if (savingRef.current) {
        queuedRef.current = true;
        if (notify) notifyQueuedRef.current = true;
        return;
      }
      if (conflictRef.current || runningRef.current) return;
      if (errorRef.current !== null && !force) return;
      if (!dirtyRef.current && !notify) return;

      clearTimer();
      if (!retry) retryAttemptedRef.current = false;
      savingRef.current = true;
      errorRef.current = null;
      if (mountedRef.current) {
        setSaving(true);
        setError(null);
      }

      try {
        const saved = await api.update(projectId, {
          graph: graphRef.current,
          expectedRevision: revisionRef.current,
        });
        revisionRef.current = saved.revision;
        dirtyRef.current = false;
        conflictRef.current = false;
        retryAttemptedRef.current = false;
        if (mountedRef.current) {
          setRevision(saved.revision);
          setDirty(false);
          setConflict(false);
          setError(null);
          const savedAt = new Date();
          lastSavedRef.current = savedAt;
          setLastSavedAt(savedAt);
        }
        if (notify || notifyQueuedRef.current) toast.success('Project saved.');
      } catch (caught) {
        if (caught instanceof ApiClientError && caught.status === 409) {
          conflictRef.current = true;
          if (mountedRef.current) {
            setConflict(true);
            setError(null);
          }
          toast.error(CONFLICT_TOAST);
        } else {
          const retryable =
            !(caught instanceof ApiClientError) || caught.status >= 500;
          if (retryable && !retry && !retryAttemptedRef.current) {
            retryAttemptedRef.current = true;
            timerRef.current = window.setTimeout(() => {
              timerRef.current = null;
              void performSave({ notify, force: true, retry: true });
            }, retryDelayMs);
          } else {
            const message = messageFor(caught);
            errorRef.current = message;
            if (mountedRef.current) setError(message);
          }
        }
      } finally {
        savingRef.current = false;
        notifyQueuedRef.current = false;
        if (mountedRef.current) setSaving(false);
        if (queuedRef.current) {
          queuedRef.current = false;
          if (
            timerRef.current === null &&
            dirtyRef.current &&
            !conflictRef.current &&
            errorRef.current === null
          ) {
            timerRef.current = window.setTimeout(() => {
              timerRef.current = null;
              void performSave({ notify: false });
            }, debounceMs);
          }
        }
      }
    },
    [api, clearTimer, debounceMs, graphRef, projectId, retryDelayMs],
  );

  const schedule = useCallback((): void => {
    clearTimer();
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      void performSave({ notify: false });
    }, debounceMs);
  }, [clearTimer, debounceMs, performSave]);

  // Lifecycle effects must not treat a callback identity change as an editor
  // unmount; they read the latest save function through refs instead.
  const performSaveRef = useRef(performSave);
  performSaveRef.current = performSave;
  const scheduleRef = useRef(schedule);
  scheduleRef.current = schedule;

  const markDirty = useCallback((): void => {
    dirtyRef.current = true;
    if (mountedRef.current) setDirty(true);
    if (conflictRef.current) return;
    if (errorRef.current !== null) {
      errorRef.current = null;
      retryAttemptedRef.current = false;
      if (mountedRef.current) setError(null);
    }
    if (runningRef.current) return;
    schedule();
  }, [schedule]);

  const loaded = useCallback(
    (project: ProjectDocument): void => {
      clearTimer();
      readyRef.current = true;
      revisionRef.current = project.revision;
      dirtyRef.current = false;
      conflictRef.current = false;
      errorRef.current = null;
      retryAttemptedRef.current = false;
      queuedRef.current = false;
      notifyQueuedRef.current = false;
      lastSavedRef.current = null;
      if (mountedRef.current) {
        setRevision(project.revision);
        setDirty(false);
        setConflict(false);
        setError(null);
        setLastSavedAt(null);
      }
    },
    [clearTimer],
  );

  const saveNow = useCallback((): void => {
    if (conflictRef.current) return;
    if (savingRef.current) {
      queuedRef.current = true;
      notifyQueuedRef.current = true;
      return;
    }
    // A debounced save may already have persisted the exact current graph; the
    // toolbar click should still confirm success without bumping the revision.
    if (!dirtyRef.current && lastSavedRef.current !== null) {
      toast.success('Project saved.');
      return;
    }
    void performSave({ notify: true });
  }, [performSave]);

  const retry = useCallback((): void => {
    if (conflictRef.current) return;
    errorRef.current = null;
    retryAttemptedRef.current = false;
    if (mountedRef.current) setError(null);
    void performSave({ notify: true, force: true });
  }, [performSave]);

  // Runs are compiled from an in-memory snapshot; saving mid-run would race the
  // persisted graph against the plan that is executing.
  useEffect(() => {
    runningRef.current = isRunning;
    if (isRunning) {
      clearTimer();
      return;
    }
    if (dirtyRef.current && !conflictRef.current && errorRef.current === null) {
      scheduleRef.current();
    }
  }, [clearTimer, isRunning]);

  // Flush on pagehide and on route changes (component unmount).
  useEffect(() => {
    mountedRef.current = true;
    const onPageHide = (): void => {
      void performSaveRef.current({ notify: false, force: true });
    };
    window.addEventListener('pagehide', onPageHide);
    return () => {
      mountedRef.current = false;
      window.removeEventListener('pagehide', onPageHide);
      if (dirtyRef.current && !conflictRef.current && !runningRef.current) {
        void performSaveRef.current({ notify: false, force: true });
      }
    };
  }, []);

  const status = useMemo((): string => {
    if (conflict) return 'Conflict — reload required';
    if (saving) return 'Saving…';
    if (error !== null) return 'Save failed — Retry';
    if (dirty) return 'Unsaved changes';
    if (lastSavedAt !== null) {
      return `Saved revision ${revision} at ${lastSavedAt.toLocaleTimeString()}`;
    }
    return `Loaded revision ${revision}`;
  }, [conflict, dirty, error, lastSavedAt, revision, saving]);

  return {
    revision,
    dirty,
    saving,
    conflict,
    error,
    status,
    lastSavedAt,
    markDirty,
    loaded,
    saveNow,
    retry,
  };
}
