import { useCallback, useEffect, useRef, useState } from 'react';
import type { Asset, Job, ModelInfo } from '@minkai/shared';
import { ApiClientError, createApiClient } from './api-client';
import { describeError, type ErrorGuidance } from './provider-error';
import { buildJobBodies } from './studio-request';
import { defaultSettings } from './studio-settings';
import { useJobEvents } from './use-job-events';

export type DemoStatus = 'loading' | 'ready' | 'running' | 'done' | 'error';

export interface DemoGeneration {
  status: DemoStatus;
  model: ModelInfo | null;
  progress: number;
  asset: Asset | null;
  guidance: ErrorGuidance | null;
  generate: (prompt: string) => Promise<void>;
  reset: () => void;
}

// The demo always runs on the no-key local Mock provider so it works offline
// with zero setup. We pick its first text-to-image model from the live catalog
// rather than hardcoding an id that could change.
const DEMO_PROVIDER = 'mock-local';

function guidanceFrom(error: unknown): ErrorGuidance {
  return describeError(
    error instanceof ApiClientError ? error.code : null,
    error instanceof Error ? error.message : null,
  );
}

export function useDemoGeneration(): DemoGeneration {
  const [model, setModel] = useState<ModelInfo | null>(null);
  const [status, setStatus] = useState<DemoStatus>('loading');
  const [progress, setProgress] = useState(0);
  const [asset, setAsset] = useState<Asset | null>(null);
  const [guidance, setGuidance] = useState<ErrorGuidance | null>(null);
  const jobId = useRef<string | null>(null);
  const client = useRef(createApiClient());

  useEffect(() => {
    let cancelled = false;
    client.current
      .models()
      .then((models) => {
        if (cancelled) return;
        const demo =
          models.find(
            (m) => m.provider === DEMO_PROVIDER && m.capabilities.includes('text-to-image'),
          ) ?? null;
        setModel(demo);
        if (demo) {
          setStatus('ready');
        } else {
          setStatus('error');
          setGuidance(describeError('unsupported', 'No demo model is available on this server.'));
        }
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setStatus('error');
        setGuidance(guidanceFrom(error));
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const onJob = useCallback((job: Job): void => {
    if (job.id !== jobId.current) return;
    setProgress(job.progress);
    if (job.status === 'succeeded') {
      setStatus('done');
      client.current
        .assets(job.id)
        .then((assets) => setAsset(assets[0] ?? null))
        .catch(() => setAsset(null));
    } else if (job.status === 'failed' || job.status === 'canceled') {
      setStatus('error');
      setGuidance(describeError(job.errorCode, job.error));
    }
  }, []);

  useJobEvents(onJob);

  const generate = useCallback(
    async (prompt: string): Promise<void> => {
      if (!model || status === 'running') return;
      const trimmed = prompt.trim();
      if (trimmed.length === 0) {
        setGuidance(describeError('invalid-input', 'Describe what you want to create.'));
        setStatus('error');
        return;
      }
      setStatus('running');
      setProgress(0);
      setAsset(null);
      setGuidance(null);
      try {
        const settings = { ...defaultSettings(model, 'image'), prompt: trimmed };
        const body = buildJobBodies(settings, model)[0];
        if (!body) throw new Error('Could not build a demo request.');
        const job = await client.current.createJob(body);
        jobId.current = job.id;
        // Reconcile the initial state too: a fast Mock may already be finished.
        onJob(job);
      } catch (error) {
        setStatus('error');
        setGuidance(guidanceFrom(error));
      }
    },
    [model, status, onJob],
  );

  const reset = useCallback((): void => {
    if (!model) return;
    jobId.current = null;
    setProgress(0);
    setAsset(null);
    setGuidance(null);
    setStatus('ready');
  }, [model]);

  return { status, model, progress, asset, guidance, generate, reset };
}
