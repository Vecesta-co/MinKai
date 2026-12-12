import { useCallback, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import type { CanvasGraph, Job, ModelInfo } from '@minkai/shared';
import { toast } from '@minkai/ui';
import { createProjectApiClient } from './api-projects';
import { buildJobBodies, capabilityNeedsReference, pickCapability } from './studio-request';
import type { StudioSettings } from './studio-settings';
import { buildGraphFromStudio, type AssetRef, type StudioModelKind } from './studio-to-graph';

// One shared action for both Studio entry points: the page button (current form)
// and the gallery item menu (that item's stored prompt/params). It always creates
// a brand-new project, so an already-open project is never overwritten.

export function projectNameFor(modelId: string, now: Date = new Date()): string {
  const pad = (value: number): string => String(value).padStart(2, '0');
  const stamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}`;
  return `${modelId} · ${stamp}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function kindOf(capability: string): StudioModelKind {
  return capability === 'text-to-video' || capability === 'image-to-video' ? 'video' : 'image';
}

function referencesFromJob(job: Job): AssetRef[] {
  const inputs = Array.isArray(job.input.inputs) ? job.input.inputs : [];
  return inputs
    .filter((value): value is string => typeof value === 'string' && value.length > 0)
    .map((assetId) => ({ assetId }));
}

function messageFor(error: unknown): string {
  return error instanceof Error ? error.message : 'Could not open this in Canvas.';
}

export interface OpenInCanvasOptions {
  settings: StudioSettings;
  selectedModel: ModelInfo | null;
  generating: boolean;
}

export interface OpenInCanvasController {
  openCurrent: () => Promise<void>;
  openJob: (job: Job) => Promise<void>;
  busy: boolean;
  disabled: boolean;
}

interface GraphPlan {
  modelId: string;
  graph: CanvasGraph;
}

export function useOpenInCanvas({
  settings,
  selectedModel,
  generating,
}: OpenInCanvasOptions): OpenInCanvasController {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);

  const run = useCallback(
    async (build: () => GraphPlan): Promise<void> => {
      if (busyRef.current || generating) return;
      busyRef.current = true;
      setBusy(true);
      try {
        const { modelId, graph } = build();
        const name = projectNameFor(modelId);
        const project = await createProjectApiClient().create({ name, graph });
        toast.success(`Created project ${project.name}`);
        navigate(`/canvas?project=${encodeURIComponent(project.id)}`);
      } catch (error) {
        toast.error(messageFor(error));
      } finally {
        busyRef.current = false;
        setBusy(false);
      }
    },
    [generating, navigate],
  );

  const openCurrent = useCallback((): Promise<void> => {
    return run(() => {
      const model = selectedModel;
      if (!model) throw new Error('Choose a model before opening it in Canvas.');
      const capability = pickCapability(model, settings.mode, settings.referenceAssetId !== null);
      if (capabilityNeedsReference(capability) && settings.referenceAssetId === null) {
        throw new Error('This model needs a reference image — drop one in first.');
      }
      // Reuse the generation mapping so the graph runs the same job the Studio
      // form would have submitted (aspect, duration and seed folded in).
      const body = buildJobBodies(settings, model)[0];
      if (!body) throw new Error('Could not prepare this generation.');
      const references: AssetRef[] =
        settings.referenceAssetId === null ? [] : [{ assetId: settings.referenceAssetId }];
      const graph = buildGraphFromStudio({
        modelId: model.id,
        modelKind: settings.mode,
        params: body.params,
        prompt: body.prompt,
        negativePrompt: body.negativePrompt,
        references,
        seed: body.seed,
        batchCount: settings.batchCount,
      });
      return { modelId: model.id, graph };
    });
  }, [run, selectedModel, settings]);

  const openJob = useCallback(
    (job: Job): Promise<void> => {
      return run(() => {
        const graph = buildGraphFromStudio({
          modelId: job.modelId,
          modelKind: kindOf(job.capability),
          params: isRecord(job.input.params) ? job.input.params : {},
          prompt: typeof job.input.prompt === 'string' ? job.input.prompt : '',
          negativePrompt:
            typeof job.input.negativePrompt === 'string' ? job.input.negativePrompt : undefined,
          references: referencesFromJob(job),
          seed: typeof job.input.seed === 'number' ? job.input.seed : undefined,
        });
        return { modelId: job.modelId, graph };
      });
    },
    [run],
  );

  return { openCurrent, openJob, busy, disabled: generating || busy };
}
