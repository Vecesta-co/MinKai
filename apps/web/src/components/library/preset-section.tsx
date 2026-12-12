import { useMemo, useState } from 'react';
import { Download, Play, Star, Trash2, Upload } from 'lucide-react';
import { matchesPreset, serializePresetFile, type Preset } from '@minkai/shared';
import { Badge, Button, Card, CardContent, toast } from '@minkai/ui';
import { downloadFile } from '@/lib/download-file';
import { validationErrorDetails } from '@/lib/import-error';
import { readPresetImportFile } from '@/lib/preset-import';
import { createPhase8ApiClient } from '@/lib/phase8-api';

function shortDate(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function PresetSection({
  presets,
  query,
  onUse,
  onChanged,
}: {
  presets: Preset[];
  query: string;
  onUse: (preset: Preset) => void;
  onChanged: (presets: Preset[]) => void;
}) {
  const [favoriteOnly, setFavoriteOnly] = useState(false);
  const [tag, setTag] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const tags = useMemo(
    () => [...new Set(presets.flatMap((preset) => preset.tags))].sort(),
    [presets],
  );
  const visible = useMemo(
    () =>
      presets.filter((preset) =>
        matchesPreset(preset, query, tag || undefined, favoriteOnly ? true : undefined),
      ),
    [favoriteOnly, presets, query, tag],
  );

  async function favorite(preset: Preset): Promise<void> {
    setBusy(true);
    try {
      const updated = await createPhase8ApiClient().favoritePreset(preset.id, !preset.favorite);
      onChanged(presets.map((entry) => (entry.id === updated.id ? updated : entry)));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not update this preset.');
    } finally {
      setBusy(false);
    }
  }

  async function remove(preset: Preset): Promise<void> {
    if (!window.confirm(`Delete “${preset.name}”? This cannot be undone.`)) return;
    setBusy(true);
    try {
      await createPhase8ApiClient().removePreset(preset.id);
      onChanged(presets.filter((entry) => entry.id !== preset.id));
      toast.success(`Deleted “${preset.name}”.`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not delete this preset.');
    } finally {
      setBusy(false);
    }
  }

  async function importFile(file: File | undefined): Promise<void> {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const content = await readPresetImportFile(file);
      const result = await createPhase8ApiClient().importPresets(content);
      onChanged(await createPhase8ApiClient().presets());
      toast.success(`Imported ${result.imported} preset${result.imported === 1 ? '' : 's'}.`);
    } catch (caught) {
      const details = validationErrorDetails(caught);
      setError(
        details
          ? `This preset file is invalid: ${details}`
          : caught instanceof Error
            ? caught.message
            : 'Could not import presets.',
      );
    } finally {
      setBusy(false);
    }
  }

  function exportVisible(): void {
    try {
      downloadFile('minkai-presets.json', serializePresetFile(visible));
      toast.success(`Exported ${visible.length} preset${visible.length === 1 ? '' : 's'}.`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not export presets.');
    }
  }

  return (
    <section aria-label="Presets" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-lg font-semibold">Presets</h2>
        <Badge variant="secondary">{visible.length}</Badge>
        <div className="ml-auto flex flex-wrap gap-2">
          <Button
            size="sm"
            variant={favoriteOnly ? 'default' : 'outline'}
            aria-pressed={favoriteOnly}
            onClick={() => setFavoriteOnly((value) => !value)}
          >
            <Star aria-hidden /> Favorites
          </Button>
          <select
            aria-label="Preset tag"
            value={tag}
            onChange={(event) => setTag(event.target.value)}
            className="h-8 rounded-md border border-input bg-background px-2 text-xs"
          >
            <option value="">All tags</option>
            {tags.map((entry) => (
              <option key={entry} value={entry}>
                {entry}
              </option>
            ))}
          </select>
          <Button
            size="sm"
            variant="outline"
            disabled={busy || visible.length === 0}
            onClick={exportVisible}
          >
            <Download aria-hidden /> Export
          </Button>
          <label className="inline-flex h-8 cursor-pointer items-center gap-2 rounded-md border border-input px-3 text-xs font-medium hover:bg-accent">
            <Upload aria-hidden /> Import
            <input
              className="sr-only"
              type="file"
              accept=".json,application/json"
              disabled={busy}
              onChange={(event) => {
                void importFile(event.target.files?.[0]);
                event.target.value = '';
              }}
            />
          </label>
        </div>
      </div>
      {error ? (
        <div
          role="alert"
          className="rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive"
        >
          {error}
        </div>
      ) : null}
      {visible.length === 0 ? (
        <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
          No presets match. Save an effective Studio prompt and settings as a preset to reuse it
          here.
        </p>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {visible.map((preset) => (
            <Card key={preset.id}>
              <CardContent className="flex h-full flex-col gap-3 pt-6">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-semibold">{preset.name}</h3>
                    <p className="text-xs text-muted-foreground">
                      {preset.modelId} · {shortDate(preset.updatedAt)}
                    </p>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-8"
                    aria-label={`${preset.favorite ? 'Unfavorite' : 'Favorite'} ${preset.name}`}
                    aria-pressed={preset.favorite}
                    disabled={busy}
                    onClick={() => void favorite(preset)}
                  >
                    <Star
                      aria-hidden
                      className={preset.favorite ? 'fill-current text-amber-500' : ''}
                    />
                  </Button>
                </div>
                <p className="line-clamp-3 flex-1 text-sm text-muted-foreground">{preset.prompt}</p>
                <div className="flex flex-wrap gap-1">
                  {preset.tags.map((entry) => (
                    <button key={entry} type="button" onClick={() => setTag(entry)}>
                      <Badge variant="outline">{entry}</Badge>
                    </button>
                  ))}
                </div>
                <div className="flex gap-2">
                  <Button size="sm" onClick={() => onUse(preset)}>
                    <Play aria-hidden /> Use in Studio
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label={`Delete ${preset.name}`}
                    disabled={busy}
                    onClick={() => void remove(preset)}
                  >
                    <Trash2 aria-hidden /> Delete
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </section>
  );
}
