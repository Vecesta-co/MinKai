import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Asset, CreateJobBody, Job, ModelInfo } from '@minkai/shared';
import { toast } from '@minkai/ui';
import { ApiClientError, createApiClient } from './api-client';
import { describeError } from './provider-error';
import { buildJobBodies, capabilityNeedsReference } from './studio-request';
import {
  defaultSettings,
  loadSettings,
  saveSettings,
  settingsFromJob,
  type StudioMode,
  type StudioSettings,
} from './studio-settings';
import { useHardwareProfile } from './use-hardware-profile';
import { useStudioHistory, type StudioHistory } from './use-studio-history';
import { useStudioModels, type StudioModels } from './use-studio-models';

const EMPTY_SETTINGS: StudioSettings = {
  mode: 'image',
  modelId: '',
  prompt: '',
  negativePrompt: '',
  params: {},
  aspectRatio: '1:1',
  duration: 5,
  seed: null,
  batchCount: 1,
  referenceAssetId: null,
};

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      resolve(result.slice(result.indexOf(',') + 1));
    };
    reader.onerror = () => reject(new Error('Could not read the file.'));
    reader.readAsDataURL(file);
  });
}

function guidanceFrom(error: unknown): ReturnType<typeof describeError> {
  return describeError(
    error instanceof ApiClientError ? error.code : null,
    error instanceof Error ? error.message : null,
  );
}

// Prompt, seed, batch and reference survive a model/mode switch; the model's
// own parameters reset to its defaults.
function keepAcrossModel(current: StudioSettings, base: StudioSettings): StudioSettings {
  return {
    ...base,
    prompt: current.prompt,
    negativePrompt: current.negativePrompt,
    seed: current.seed,
    batchCount: current.batchCount,
    referenceAssetId: current.referenceAssetId,
  };
}

export interface StudioApi {
  models: StudioModels;
  history: StudioHistory;
  profile: ReturnType<typeof useHardwareProfile>['state'];
  settings: StudioSettings;
  selectedModel: ModelInfo | null;
  reference: Asset | null;
  uploading: boolean;
  generating: boolean;
  canGenerate: boolean;
  progressJobs: Job[];
  update: (patch: Partial<StudioSettings>) => void;
  setMode: (mode: StudioMode) => void;
  selectModel: (id: string) => void;
  resetParams: () => void;
  randomizeSeed: () => void;
  uploadReference: (file: File) => Promise<void>;
  clearReference: () => void;
  generate: () => Promise<void>;
  cancel: (id: string) => Promise<void>;
  retry: (job: Job) => Promise<void>;
  reuse: (job: Job) => void;
  dismiss: (id: string) => void;
}

export function useStudio(): StudioApi {
  const models = useStudioModels();
  const history = useStudioHistory();
  const hardware = useHardwareProfile();
  const [settings, setSettings] = useState<StudioSettings>(() => loadSettings() ?? EMPTY_SETTINGS);
  const [reference, setReference] = useState<Asset | null>(null);
  const [uploading, setUploading] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [sessionIds, setSessionIds] = useState<string[]>([]);
  const initialized = useRef(false);

  // Reconcile persisted settings once the catalog arrives; otherwise default to
  // the first available model so a no-keys user can generate immediately.
  useEffect(() => {
    if (!models.ready || initialized.current) return;
    initialized.current = true;
    setSettings((current) => {
      const saved = loadSettings();
      if (saved && models.models.some((model) => model.id === saved.modelId)) return saved;
      const first = models.modeModels(current.mode)[0] ?? models.models[0];
      return first ? defaultSettings(first, current.mode) : current;
    });
  }, [models.ready, models.models, models.modeModels]);

  useEffect(() => {
    if (initialized.current) saveSettings(settings);
  }, [settings]);

  const selectedModel = useMemo(
    () => models.models.find((model) => model.id === settings.modelId) ?? null,
    [models.models, settings.modelId],
  );

  // Restore a persisted reference image once history (or a direct fetch) has it.
  useEffect(() => {
    const id = settings.referenceAssetId;
    if (id === null) {
      setReference(null);
      return;
    }
    if (reference?.id === id) return;
    const known = history.assets.find((asset) => asset.id === id);
    if (known) {
      setReference(known);
      return;
    }
    let cancelled = false;
    createApiClient()
      .getAsset(id)
      .then((asset) => {
        if (!cancelled) setReference(asset);
      })
      .catch(() => {
        if (!cancelled) setReference(null);
      });
    return () => {
      cancelled = true;
    };
  }, [settings.referenceAssetId, reference?.id, history.assets]);

  const update = useCallback((patch: Partial<StudioSettings>): void => {
    setSettings((current) => ({ ...current, ...patch }));
  }, []);

  const setMode = useCallback(
    (mode: StudioMode): void => {
      setSettings((current) => {
        if (current.mode === mode) return current;
        const first = models.modeModels(mode)[0];
        const base = first ? defaultSettings(first, mode) : { ...current, mode };
        return keepAcrossModel(current, base);
      });
    },
    [models],
  );

  const selectModel = useCallback(
    (id: string): void => {
      const model = models.models.find((entry) => entry.id === id);
      if (!model) return;
      setSettings((current) => keepAcrossModel(current, defaultSettings(model, current.mode)));
    },
    [models.models],
  );

  const resetParams = useCallback((): void => {
    if (!selectedModel) return;
    setSettings((current) => keepAcrossModel(current, defaultSettings(selectedModel, current.mode)));
  }, [selectedModel]);

  const randomizeSeed = useCallback((): void => {
    update({ seed: Math.floor(Math.random() * 2_147_483_647) });
  }, [update]);

  const uploadReference = useCallback(
    async (file: File): Promise<void> => {
      setUploading(true);
      try {
        const dataBase64 = await fileToBase64(file);
        const asset = await createApiClient().uploadAsset(file.type, dataBase64);
        setReference(asset);
        update({ referenceAssetId: asset.id });
      } catch (error) {
        toast.error(guidanceFrom(error).message);
      } finally {
        setUploading(false);
      }
    },
    [update],
  );

  const clearReference = useCallback((): void => {
    setReference(null);
    update({ referenceAssetId: null });
  }, [update]);

  const track = useCallback((job: Job): void => {
    history.ingest(job);
    setSessionIds((prev) => [job.id, ...prev.filter((id) => id !== job.id)]);
  }, [history]);

  const generate = useCallback(async (): Promise<void> => {
    const model = selectedModel;
    if (!model || generating) return;
    if (settings.prompt.trim().length === 0) {
      toast.error('Describe what you want to create.');
      return;
    }
    if (!models.modelAvailable(model)) {
      toast.error('Add an API key for this provider first.');
      return;
    }
    const bodies = buildJobBodies(settings, model);
    const capability = bodies[0]?.capability;
    if (capability && capabilityNeedsReference(capability) && settings.referenceAssetId === null) {
      toast.error('This model needs a reference image — drop one in first.');
      return;
    }
    setGenerating(true);
    try {
      const client = createApiClient();
      for (const body of bodies) track(await client.createJob(body));
    } catch (error) {
      toast.error(guidanceFrom(error).message);
    } finally {
      setGenerating(false);
    }
  }, [selectedModel, generating, settings, models, track]);

  const cancel = useCallback(async (id: string): Promise<void> => {
    try {
      track(await createApiClient().cancelJob(id));
    } catch (error) {
      toast.error(guidanceFrom(error).message);
    }
  }, [track]);

  const retry = useCallback(
    async (job: Job): Promise<void> => {
      const input = job.input;
      const params = typeof input.params === 'object' && input.params !== null ? input.params : {};
      const inputs = Array.isArray(input.inputs) ? input.inputs.filter((v): v is string => typeof v === 'string') : [];
      const body: CreateJobBody = {
        providerId: job.providerId,
        modelId: job.modelId,
        capability: job.capability,
        prompt: typeof input.prompt === 'string' ? input.prompt : '',
        negativePrompt: typeof input.negativePrompt === 'string' ? input.negativePrompt : undefined,
        params: params as Record<string, unknown>,
        inputs,
        seed: typeof input.seed === 'number' ? input.seed : undefined,
      };
      setGenerating(true);
      try {
        const created = await createApiClient().createJob(body);
        setSessionIds((prev) => prev.filter((id) => id !== job.id));
        track(created);
      } catch (error) {
        toast.error(guidanceFrom(error).message);
      } finally {
        setGenerating(false);
      }
    },
    [track],
  );

  const reuse = useCallback(
    (job: Job): void => {
      const next = settingsFromJob(job, models.models);
      if (next) {
        setSettings(next);
        toast.success('Settings restored from this generation.');
      }
    },
    [models.models],
  );

  const dismiss = useCallback((id: string): void => {
    setSessionIds((prev) => prev.filter((entry) => entry !== id));
  }, []);

  const progressJobs = useMemo(() => {
    const ids = new Set(sessionIds);
    return history.jobs.filter((job) => ids.has(job.id) || job.status === 'queued' || job.status === 'running');
  }, [history.jobs, sessionIds]);

  const canGenerate =
    selectedModel !== null &&
    models.modelAvailable(selectedModel) &&
    settings.prompt.trim().length > 0 &&
    !generating;

  return {
    models,
    history,
    profile: hardware.state,
    settings,
    selectedModel,
    reference,
    uploading,
    generating,
    canGenerate,
    progressJobs,
    update,
    setMode,
    selectModel,
    resetParams,
    randomizeSeed,
    uploadReference,
    clearReference,
    generate,
    cancel,
    retry,
    reuse,
    dismiss,
  };
}