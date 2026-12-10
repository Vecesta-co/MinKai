import { useCallback, useEffect, useMemo, useReducer, useRef } from 'react';
import type { CanvasGraph } from '@minkai/shared';
import { toast } from '@minkai/ui';
import { EVENTS_PATH } from '@/lib/api-client';
import { createCanvasRunApiClient } from '@/lib/api-canvas';
import { ApiClientError } from '@/lib/api-http';
import {
  canvasNodeEventSchema,
  canvasRunReducer,
  initialRunState,
  type CanvasNodeEvent,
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

const POLL_MS = 500;

function messageFor(error: unknown): string {
  return error instanceof Error ? error.message : 'Could not start this run.';
}

export function useCanvasRun(): CanvasRunController {
  const api = useMemo(() => createCanvasRunApiClient(), []);
  const [runState, dispatch] = useReducer(canvasRunReducer, undefined, initialRunState);

  // A canvas-node event can arrive before the POST 202 response resolves, so
  // buffer while starting and replay only the accepted run's frames afterwards.
  const startingRef = useRef(false);
  const bufferRef = useRef<CanvasNodeEvent[]>([]);
  const runIdRef = useRef<string | null>(null);

  useEffect(() => {
    runIdRef.current = runState.runId;
  }, [runState.runId]);

  useEffect(() => {
    const source = new EventSource(EVENTS_PATH);
    const listener = (event: MessageEvent): void => {
      let parsed: ReturnType<typeof canvasNodeEventSchema.safeParse>;
      try {
        parsed = canvasNodeEventSchema.safeParse(JSON.parse(String(event.data)));
      } catch {
        return;
      }
      if (!parsed.success) return;
      if (startingRef.current) {
        bufferRef.current.push(parsed.data);
        if (bufferRef.current.length > 1000) bufferRef.current.shift();
        return;
      }
      if (runIdRef.current !== null && parsed.data.runId === runIdRef.current) {
        dispatch({ type: 'event', event: parsed.data });
      }
    };
    // Native EventSource reconnects automatically and sends Last-Event-ID; the
    // server replays from its ring buffer and the reducer drops duplicate frames.
    source.addEventListener('canvas-node', listener);
    return () => {
      source.removeEventListener('canvas-node', listener);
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
        for (const event of bufferRef.current.splice(0)) {
          if (event.runId === accepted.runId) dispatch({ type: 'event', event });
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
      // A 404 means the run finished before the click landed; terminal events
      // or the poll will settle the UI, so it is not worth a toast.
      if (!(error instanceof ApiClientError && error.status === 404)) {
        toast.error(error instanceof Error ? error.message : 'Could not cancel this run.');
      }
    }
  }, [api, runState.cancelRequested, runState.lifecycle, runState.runId]);

  const reset = useCallback((): void => {
    dispatch({ type: 'reset' });
  }, []);

  // GET is authoritative but 404s until completion, so poll alongside SSE while
  // running; SSE still paints each node and the reducer ignores duplicates.
  useEffect(() => {
    const runId = runState.runId;
    if (runState.lifecycle !== 'running' || runId === null) return;
    let active = true;
    const poll = async (): Promise<void> => {
      try {
        const result = await api.status(runId);
        if (active) dispatch({ type: 'finish', result });
      } catch {
        // 404 while running is expected; transient failures leave SSE in charge.
      }
    };
    void poll();
    const timer = window.setInterval(() => void poll(), POLL_MS);
    return () => {
      active = false;
      window.clearInterval(timer);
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
