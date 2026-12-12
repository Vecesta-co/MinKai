import { useMemo, useState } from 'react';
import { Box, Check, LoaderCircle } from 'lucide-react';
import type { AppDefinition, ModelInfo } from '@minkai/shared';
import { Button, Card, CardContent, Input, Label, toast } from '@minkai/ui';
import { describeParams } from '@/lib/param-schema';
import { createPhase8ApiClient } from '@/lib/phase8-api';
import { buildStudioApp } from '@/lib/publish-app';
import type { StudioSettings } from '@/lib/studio-settings';
import { Field } from './controls';

export function PublishAppPanel({
  settings,
  model,
  onPublished,
}: {
  settings: StudioSettings;
  model: ModelInfo;
  onPublished: (app: AppDefinition) => void;
}) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(`${model.name} App`);
  const [description, setDescription] = useState('');
  const [exposed, setExposed] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const available = useMemo(() => describeParams(model.params, []), [model.params]);
  const maxParams =
    20 - (settings.negativePrompt.trim() ? 1 : 0) - (settings.seed === null ? 0 : 1) - 1;
  const portable = settings.referenceAssetId === null;
  const ready = portable && settings.prompt.trim().length > 0 && name.trim().length > 0;

  const publish = async (): Promise<void> => {
    setBusy(true);
    setError(null);
    try {
      const definition = buildStudioApp({
        name,
        description,
        settings,
        model,
        exposedKeys: exposed,
      });
      const record = await createPhase8ApiClient().createApp(definition);
      toast.success(`Published “${record.definition.name}”.`);
      onPublished(record.definition);
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : 'Could not publish this App.';
      setError(message);
      toast.error(message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="border-t pt-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold">Publish as App</h3>
          <p className="text-xs text-muted-foreground">
            Turn this setup into a simple shareable form.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          disabled={!portable || settings.prompt.trim().length === 0}
          onClick={() => setOpen((value) => !value)}
        >
          <Box aria-hidden /> {open ? 'Close' : 'Publish'}
        </Button>
      </div>
      {!portable ? (
        <p className="mt-2 text-xs text-muted-foreground">
          Remove the reference image to publish a portable App; App files do not bundle local
          assets.
        </p>
      ) : null}
      {open ? (
        <Card className="mt-3 border-dashed shadow-none">
          <CardContent className="flex flex-col gap-4 p-4">
            <Field label="App name" htmlFor="app-name">
              <Input
                id="app-name"
                value={name}
                maxLength={80}
                onChange={(event) => setName(event.target.value)}
              />
            </Field>
            <Field
              label="Description"
              htmlFor="app-description"
              hint="Shown before someone opens the App."
            >
              <Input
                id="app-description"
                value={description}
                maxLength={500}
                onChange={(event) => setDescription(event.target.value)}
              />
            </Field>
            <div>
              <Label>Expose model parameters</Label>
              <p className="mb-2 text-xs text-muted-foreground">
                The scene field is always included. Choose up to {maxParams} additional controls.
              </p>
              {available.length > 0 ? (
                <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
                  {available.map((field) => {
                    const checked = exposed.includes(field.key);
                    const constraints = [
                      field.min !== undefined ? `min ${field.min}` : '',
                      field.max !== undefined ? `max ${field.max}` : '',
                      field.step ? `step ${field.step}` : '',
                    ]
                      .filter(Boolean)
                      .join(' · ');
                    return (
                      <label
                        key={field.key}
                        className="flex cursor-pointer items-start gap-2 rounded-md border p-2 text-sm"
                      >
                        <input
                          type="checkbox"
                          className="mt-1"
                          checked={checked}
                          disabled={!checked && exposed.length >= maxParams}
                          onChange={() =>
                            setExposed((current) =>
                              checked
                                ? current.filter((key) => key !== field.key)
                                : [...current, field.key],
                            )
                          }
                        />
                        <span className="min-w-0">
                          <span className="font-medium">{field.label}</span>
                          <span className="block text-xs text-muted-foreground">
                            {field.kind}
                            {constraints ? ` · ${constraints}` : ''} · default{' '}
                            {String(
                              settings.params[field.key] ??
                                model.defaults[field.key] ??
                                'model default',
                            )}
                          </span>
                          <span className="block text-xs text-muted-foreground">
                            Help: Set the {field.label.toLowerCase()} used by this App.
                          </span>
                        </span>
                      </label>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">
                  This model has no additional generated parameters.
                </p>
              )}
            </div>
            {error ? (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            ) : null}
            <Button className="self-start" disabled={!ready || busy} onClick={() => void publish()}>
              {busy ? <LoaderCircle className="animate-spin" aria-hidden /> : <Check aria-hidden />}
              Publish App
            </Button>
          </CardContent>
        </Card>
      ) : null}
    </section>
  );
}
