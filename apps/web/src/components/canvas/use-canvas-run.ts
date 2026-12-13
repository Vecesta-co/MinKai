import { useCallback, useEffect, useMemo, useReducer, useRef } from 'react';
import type { CanvasGraph } from '@minkai/shared';
import { toast } from '@minkai/ui';
import { EVENTS_PATH } from '@/lib/api-client';
import { createCanvasRunApiClient } from '@/lib/api-canvas';
import { ApiClientError } from '@/lib/api-http';
import {
  canvasNodeEventSchema,
  canvasRunCompleteEventSchema,
  canvasRunReducer,
  initialRunState,
  type CanvasNodeEvent,
  type CanvasRunCompleteEvent,
  type CanvasRunState,
} from './run-state';

export interface CanvasRunController {
  runState: CanvasRunState;
  runAll: (graph: CanvasGraph) => Promise<void>;
  runSelected: (graph: CanvasGraph, selectedNodeIds: readonly string[]) => Promise<void>;
  cancel: () => Promise<void>;
  reset: () => void;
  isRunning: boolean;
}

// The terminal event normally arrives before this; a single GET is the
// safety net for a dropped frame, not a polling loop.
const FALLBACK_MS = 5000;

type BufferedFrame =
  { kind: 'node'; event: CanvasNodeEvent } | { kind: 'complete'; result: CanvasRunCompleteEvent };

function messageFor(error: unknown): string {
  return error instanceof Error ? error.message : 'Could not start this run.';
}

function parseFrame(raw: unknown): BufferedFrame | null {
  try {
    const data: unknown = JSON.parse(String(raw));
    const complete = canvasRunCompleteEventSchema.safeParse(data);
    if (complete.success) return { kind: 'complete', result: complete.data };
    const node = canvasNodeEventSchema.safeParse(data);
    if (node.success) return { kind: 'node', event: node.data };
    return null;
  } catch {
    return null;
  }
}

function frameRunId(frame: BufferedFrame): string {
  return frame.kind === 'node' ? frame.event.runId : frame.result.runId;
}

export function useCanvasRun(): CanvasRunController {
  const api = useMemo(() => createCanvasRunApiClient(), []);
  const [runState, dispatch] = useReducer(canvasRunReducer, undefined, initialRunState);

  // A terminal event can arrive before the POST 202 response resolves, so
  // buffer while starting and replay only the accepted run's frames afterwards.
  const startingRef = useRef(false);
  const bufferRef = useRef<BufferedFrame[]>([]);
  const runIdRef = useRef<string | null>(null);

  useEffect(() => {
    runIdRef.current = runState.runId;
  }, [runState.runId]);

  useEffect(() => {
    const source = new EventSource(EVENTS_PATH);
    const listener = (event: MessageEvent): void => {
      const frame = parseFrame(event.data);
      if (frame === null) return;
      if (startingRef.current) {
        bufferRef.current.push(frame);
        if (bufferRef.current.length > 1000) bufferRef.current.shift();
        return;
      }
      if (runIdRef.current !== null && frameRunId(frame) === runIdRef.current) {
        if (frame.kind === 'node') dispatch({ type: 'event', event: frame.event });
        else dispatch({ type: 'finish', result: frame.result });
      }
    };
    // Native EventSource reconnects automatically and sends Last-Event-ID; the
    // server replays from its ring buffer and the reducer drops duplicate frames.
    source.addEventListener('canvas-node', listener);
    source.addEventListener('canvas-run-complete', listener);
    return () => {
      source.removeEventListener('canvas-node', listener);
      source.removeEventListener('canvas-run-complete', listener);
      source.close();
    };
  }, []);

  const start = useCallback(
    async (graph: CanvasGraph, selectedNodeIds?: readonly string[]): Promise<void> => {
      if (startingRef.current) return;
      startingRef.current = true;
      bufferRef.current = [];
      try {
        const accepted = await api.run({ graph, selectedNodeIds });
        runIdRef.current = accepted.runId;
        startingRef.current = false;
        dispatch({
          type: 'start',
          runId: accepted.runId,
          nodeIds: graph.nodes.map((node) => node.id),
        });
        for (const frame of bufferRef.current.splice(0)) {
          if (frameRunId(frame) !== accepted.runId) continue;
          if (frame.kind === 'node') dispatch({ type: 'event', event: frame.event });
          else dispatch({ type: 'finish', result: frame.result });
        }
      } catch (error) {
        startingRef.current = false;
        bufferRef.current = [];
        const message = messageFor(error);
        dispatch({ type: 'start-failed', message });
        toast.error(message);
      }
    },
    [api],
  );

  const runAll = useCallback(
    async (graph: CanvasGraph): Promise<void> => {
      if (runState.lifecycle === 'running') return;
      await start(graph);
    },
    [runState.lifecycle, start],
  );

  const runSelected = useCallback(
    async (graph: CanvasGraph, selectedNodeIds: readonly string[]): Promise<void> => {
      if (runState.lifecycle === 'running' || selectedNodeIds.length === 0) return;
      await start(graph, selectedNodeIds);
    },
    [runState.lifecycle, start],
  );

  const cancel = useCallback(async (): Promise<void> => {
    const runId = runState.runId;
    if (runState.lifecycle !== 'running' || runId === null || runState.cancelRequested) return;
    dispatch({ type: 'cancel-requested' });
    try {
      await api.cancel(runId);
    } catch (error) {
      // A 404 means the run finished before the click landed; the completion
      // event or the fallback GET will settle the UI, so no toast is needed.
      if (!(error instanceof ApiClientError && error.status === 404)) {
        toast.error(error instanceof Error ? error.message : 'Could not cancel this run.');
      }
    }
  }, [api, runState.cancelRequested, runState.lifecycle, runState.runId]);

  const reset = useCallback((): void => {
    dispatch({ type: 'reset' });
  }, []);

  // One fallback confirmation if `canvas-run-complete` was lost. The GET only
  // succeeds once the terminal result is stored, so a still-running 404 simply
  // leaves SSE in charge.
  useEffect(() => {
    const runId = runState.runId;
    if (runState.lifecycle !== 'running' || runId === null) return;
    let active = true;
    const timer = window.setTimeout(() => {
      void api
        .status(runId)
        .then((result) => {
          if (active) dispatch({ type: 'finish', result });
        })
        .catch(() => undefined);
    }, FALLBACK_MS);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [api, runState.lifecycle, runState.runId]);

  return {
    runState,
    runAll,
    runSelected,
    cancel,
    reset,
    isRunning: runState.lifecycle === 'running',
  };
}
