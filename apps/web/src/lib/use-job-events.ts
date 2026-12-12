import { useEffect, useRef } from 'react';
import { jobSchema, type Job } from '@minkai/shared';
import { EVENTS_PATH } from './api-client';

/** Subscribes to the server's `job` SSE stream; the latest callback is always used. */
export function useJobEvents(onJob: (job: Job) => void): void {
  const handlerRef = useRef(onJob);
  useEffect(() => {
    handlerRef.current = onJob;
  }, [onJob]);

  useEffect(() => {
    const source = new EventSource(EVENTS_PATH);
    const listener = (event: MessageEvent): void => {
      try {
        const parsed = jobSchema.safeParse(JSON.parse(String(event.data)));
        if (parsed.success) handlerRef.current(parsed.data);
      } catch {
        // Malformed SSE payloads are ignored; the next event replaces them.
      }
    };
    source.addEventListener('job', listener);
    return () => {
      source.removeEventListener('job', listener);
      source.close();
    };
  }, []);
}
