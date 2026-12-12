import { useCallback, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { ImageOff, Workflow } from 'lucide-react';
import { Button, Card, CardContent, EmptyState, Skeleton, toast } from '@minkai/ui';
import { CinemaControls } from '@/components/studio/cinema-controls';
import { Gallery } from '@/components/studio/gallery';
import { GenerationControls } from '@/components/studio/generation-controls';
import { ModelPicker } from '@/components/studio/model-picker';
import { ParamForm } from '@/components/studio/param-form';
import { ProgressCards } from '@/components/studio/progress-cards';
import { PromptDock } from '@/components/studio/prompt-dock';
import { PublishAppPanel } from '@/components/studio/publish-app-panel';
import { ReferenceDropzone } from '@/components/studio/reference-dropzone';
import { SavePresetPanel } from '@/components/studio/save-preset-panel';
import { StudioHeader } from '@/components/studio/studio-header';
import { capabilityNeedsReference, pickCapability } from '@/lib/studio-request';
import { createPhase8ApiClient } from '@/lib/phase8-api';
import { useOpenInCanvas } from '@/lib/use-open-in-canvas';
import { useStudio } from '@/lib/use-studio';

export function StudioPage() {
  const studio = useStudio();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { models, history, settings, selectedModel } = studio;
  const presetId = searchParams.get('preset');
  const applyPreset = studio.applyPreset;
  const openInCanvas = useOpenInCanvas({
    settings,
    selectedModel,
    generating: studio.generating,
  });

  useEffect(() => {
    if (!presetId || !models.ready) return;
    const next = new URLSearchParams(searchParams);
    next.delete('preset');
    setSearchParams(next, { replace: true });
    let cancelled = false;
    createPhase8ApiClient()
      .preset(presetId)
      .then((preset) => {
        if (!cancelled && !applyPreset(preset))
          toast.error('This preset uses a model that is not available.');
      })
      .catch((caught: unknown) => {
        if (!cancelled)
          toast.error(caught instanceof Error ? caught.message : 'Could not load this preset.');
      });
    return () => {
      cancelled = true;
    };
  }, [presetId, models.ready, applyPreset, searchParams, setSearchParams]);

  const profile = studio.profile.kind === 'ready' ? studio.profile.profile : null;
  const modeModels = models.modeModels(settings.mode);
  const provider = selectedModel ? models.providerFor(selectedModel) : undefined;
  const capability = selectedModel
    ? pickCapability(selectedModel, settings.mode, settings.referenceAssetId !== null)
    : null;
  const needsReference = capability !== null && capabilityNeedsReference(capability);

  const modelName = useCallback(
    (id: string) => models.models.find((model) => model.id === id)?.name ?? id,
    [models.models],
  );

  const fixKey = useCallback(() => navigate('/providers'), [navigate]);
  const switchModel = useCallback(() => {
    const element = document.getElementById('studio-model');
    element?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    element?.focus();
  }, []);
  const clearFinished = useCallback(() => {
    for (const job of studio.progressJobs) {
      if (job.status !== 'queued' && job.status !== 'running') studio.dismiss(job.id);
    }
  }, [studio.progressJobs, studio.dismiss]);
  const setParam = useCallback(
    (key: string, value: unknown) =>
      studio.update({ params: { ...settings.params, [key]: value } }),
    [studio.update, settings.params],
  );

  if (!models.ready) {
    return (
      <div className="flex flex-col gap-6" role="status" aria-label="Loading Studio">
        <Skeleton className="h-40 rounded-2xl" />
        <div className="grid gap-6 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
          <Skeleton className="h-[32rem] rounded-xl" />
          <Skeleton className="h-[32rem] rounded-xl" />
        </div>
      </div>
    );
  }

  if (models.error) {
    return (
      <Card className="max-w-xl">
        <CardContent className="flex flex-col gap-3 p-6">
          <div
            role="alert"
            className="rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive"
          >
            {models.error}
          </div>
          <Button variant="outline" className="self-start" onClick={() => void models.reload()}>
            Try again
          </Button>
        </CardContent>
      </Card>
    );
  }

  if (models.models.length === 0) {
    return (
      <EmptyState
        icon={ImageOff}
        title="No models available"
        description="Connect a provider that serves an image or video model, then come back to create."
        action={
          <Button variant="outline" onClick={fixKey}>
            Go to Providers
          </Button>
        }
      />
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <StudioHeader mode={settings.mode} onMode={studio.setMode} />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] xl:grid-cols-[minmax(0,24rem)_minmax(0,1fr)]">
        <div className="studio-scroll flex flex-col gap-5 lg:sticky lg:top-20 lg:max-h-[calc(100vh-6rem)] lg:self-start lg:overflow-y-auto lg:pr-1">
          <Card>
            <CardContent className="flex flex-col gap-5 p-5">
              <ModelPicker
                models={modeModels}
                selectedId={settings.modelId}
                selected={selectedModel}
                profile={profile}
                provider={provider}
                modelAvailable={models.modelAvailable}
                onSelect={studio.selectModel}
                onFixKey={fixKey}
              />
              <PromptDock
                prompt={settings.prompt}
                negativePrompt={settings.negativePrompt}
                mode={settings.mode}
                generating={studio.generating}
                canGenerate={studio.canGenerate}
                batchCount={settings.batchCount}
                onPrompt={(value) => studio.update({ prompt: value })}
                onNegative={(value) => studio.update({ negativePrompt: value })}
                onGenerate={() => void studio.generate()}
              />
              <Button
                variant="outline"
                className="w-full"
                data-testid="open-in-canvas"
                onClick={() => void openInCanvas.openCurrent()}
                disabled={openInCanvas.disabled || selectedModel === null}
                title={studio.generating ? 'Finish current generation first' : undefined}
              >
                <Workflow aria-hidden /> Open in Canvas
              </Button>
              <ReferenceDropzone
                reference={studio.reference}
                uploading={studio.uploading}
                needsReference={needsReference}
                onUpload={(file) => void studio.uploadReference(file)}
                onClear={studio.clearReference}
              />
              <GenerationControls
                settings={settings}
                model={selectedModel}
                onUpdate={studio.update}
                onRandomizeSeed={studio.randomizeSeed}
                onReset={studio.resetParams}
              />
              <CinemaControls
                settings={settings.cinema}
                onChange={(cinema) => studio.update({ cinema })}
              />
              {selectedModel ? (
                <ParamForm model={selectedModel} values={settings.params} onChange={setParam} />
              ) : null}
              {selectedModel ? (
                <>
                  <SavePresetPanel settings={settings} model={selectedModel} />
                  <PublishAppPanel
                    settings={settings}
                    model={selectedModel}
                    onPublished={(app) => navigate(`/apps?app=${encodeURIComponent(app.id)}`)}
                  />
                </>
              ) : null}
            </CardContent>
          </Card>
        </div>

        <div className="flex min-w-0 flex-col gap-6">
          <ProgressCards
            jobs={studio.progressJobs}
            assets={history.assets}
            modelName={modelName}
            onCancel={studio.cancel}
            onRetry={studio.retry}
            onReuse={studio.reuse}
            onDismiss={studio.dismiss}
            onClearFinished={clearFinished}
            onFixKey={fixKey}
            onSwitchModel={switchModel}
          />
          <Gallery
            items={history.galleryItems}
            loading={history.loading}
            error={history.error}
            onRefresh={() => void history.refresh()}
            onFavorite={history.favorite}
            onRemove={history.remove}
            onReuse={studio.reuse}
            onOpenInCanvas={(job) => void openInCanvas.openJob(job)}
            openCanvasBlocked={openInCanvas.disabled}
            modelName={modelName}
          />
        </div>
      </div>
    </div>
  );
}
