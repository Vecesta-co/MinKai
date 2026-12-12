import { useState } from 'react';
import { BookmarkPlus, LoaderCircle } from 'lucide-react';
import type { ModelInfo } from '@minkai/shared';
import { Button, Input, toast } from '@minkai/ui';
import { createPhase8ApiClient } from '@/lib/phase8-api';
import { buildPresetDraft } from '@/lib/studio-preset';
import type { StudioSettings } from '@/lib/studio-settings';
import { Field } from './controls';

export function SavePresetPanel({
  settings,
  model,
}: {
  settings: StudioSettings;
  model: ModelInfo;
}) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [tags, setTags] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async (): Promise<void> => {
    setBusy(true);
    setError(null);
    try {
      const draft = buildPresetDraft(settings, model, name, tags.split(','));
      const preset = await createPhase8ApiClient().createPreset(draft);
      toast.success(`Saved “${preset.name}”.`);
      setName('');
      setTags('');
      setOpen(false);
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : 'Could not save this preset.';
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
          <h3 className="text-sm font-semibold">Save preset</h3>
          <p className="text-xs text-muted-foreground">
            Keep the prompt, model and parameters together.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          disabled={settings.prompt.trim().length === 0}
          onClick={() => setOpen((value) => !value)}
        >
          <BookmarkPlus aria-hidden /> {open ? 'Close' : 'Save'}
        </Button>
      </div>
      {open ? (
        <div className="mt-3 flex flex-col gap-3 rounded-lg border border-dashed p-3">
          <Field label="Preset name" htmlFor="preset-name">
            <Input
              id="preset-name"
              value={name}
              maxLength={80}
              placeholder="My cinematic look"
              onChange={(event) => setName(event.target.value)}
            />
          </Field>
          <Field label="Tags" htmlFor="preset-tags" hint="Comma-separated, up to eight tags.">
            <Input
              id="preset-tags"
              value={tags}
              onChange={(event) => setTags(event.target.value)}
              placeholder="cinematic, warm, portrait"
            />
          </Field>
          {error ? (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          ) : null}
          <Button
            className="self-start"
            disabled={name.trim().length === 0 || busy}
            onClick={() => void save()}
          >
            {busy ? (
              <LoaderCircle className="animate-spin" aria-hidden />
            ) : (
              <BookmarkPlus aria-hidden />
            )}
            Save preset
          </Button>
        </div>
      ) : null}
    </section>
  );
}
