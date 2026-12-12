import { useState } from 'react';
import { FileJson, Loader2, Upload, X } from 'lucide-react';
import type { AppPreview, AppRecord } from '@minkai/shared';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle } from '@minkai/ui';
import { readAppImportFile } from '@/lib/app-import';
import { validationErrorDetails } from '@/lib/import-error';
import { createPhase8ApiClient } from '@/lib/phase8-api';

function errorMessage(error: unknown): string {
  const details = validationErrorDetails(error);
  if (details) return `This App file is invalid: ${details}`;
  return error instanceof Error ? error.message : 'Could not read this App file.';
}

export function AppImportPanel({
  onClose,
  onImported,
}: {
  onClose: () => void;
  onImported: (record: AppRecord) => void;
}) {
  const [content, setContent] = useState<string | null>(null);
  const [preview, setPreview] = useState<AppPreview | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function choose(file: File | undefined): Promise<void> {
    if (!file) return;
    setBusy(true);
    setError(null);
    setPreview(null);
    try {
      const loaded = await readAppImportFile(file);
      setContent(loaded.content);
      setPreview(await createPhase8ApiClient().previewAppImport(loaded.content));
    } catch (caught) {
      setContent(null);
      setError(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  async function add(): Promise<void> {
    if (!content) return;
    setBusy(true);
    setError(null);
    try {
      const record = await createPhase8ApiClient().importApp(content);
      onImported(record);
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between space-y-0">
        <CardTitle>Import an App</CardTitle>
        <Button variant="ghost" size="icon" aria-label="Close App import" onClick={onClose}>
          <X aria-hidden />
        </Button>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <p className="text-sm text-muted-foreground">
          Choose a .minkai-app.json file. MinKai validates its data and shows the exact form and
          execution plan before adding it. App files cannot contain executable code.
        </p>
        <label className="flex w-fit cursor-pointer items-center gap-2 rounded-md border border-input px-3 py-2 text-sm font-medium hover:bg-accent">
          <Upload aria-hidden /> Choose App file
          <input
            className="sr-only"
            type="file"
            accept=".json,application/json"
            disabled={busy}
            onChange={(event) => {
              void choose(event.target.files?.[0]);
              event.target.value = '';
            }}
          />
        </label>
        {busy ? (
          <p role="status" className="flex items-center gap-2 text-sm">
            <Loader2 aria-hidden className="size-4 animate-spin" /> Validating App…
          </p>
        ) : null}
        {error ? (
          <div
            role="alert"
            className="rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive"
          >
            {error}
          </div>
        ) : null}
        {preview ? (
          <section
            aria-label="App import preview"
            className="flex flex-col gap-4 rounded-lg border bg-secondary/20 p-4"
          >
            <div className="flex items-start gap-3">
              <FileJson aria-hidden className="mt-1 size-5 text-primary" />
              <div className="min-w-0">
                <h3 className="font-semibold">{preview.definition.name}</h3>
                <p className="text-xs text-muted-foreground">
                  Version {preview.definition.version} · {preview.definition.id} ·{' '}
                  {preview.definition.category}
                </p>
                <p className="mt-1 text-sm">{preview.definition.description}</p>
              </div>
            </div>
            <div className="flex flex-wrap gap-1">
              {preview.definition.tags.map((tag) => (
                <Badge key={tag} variant="outline">
                  {tag}
                </Badge>
              ))}
            </div>
            <div>
              <h4 className="text-sm font-semibold">Form ({preview.form.length} fields)</h4>
              <ul className="mt-2 space-y-2">
                {preview.form.map((field) => (
                  <li key={field.id} className="rounded-md border bg-background p-2 text-sm">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium">{field.label}</span>
                      <Badge variant="secondary">{field.type}</Badge>
                      {field.required ? <Badge variant="outline">required</Badge> : null}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Default: {String(field.defaultValue)}
                    </p>
                    {field.help ? (
                      <p className="text-xs text-muted-foreground">{field.help}</p>
                    ) : null}
                    {field.min !== undefined ||
                    field.max !== undefined ||
                    field.step !== undefined ? (
                      <p className="text-xs text-muted-foreground">
                        Range: {field.min ?? 'none'} to {field.max ?? 'none'} · step{' '}
                        {field.step ?? 'any'}
                      </p>
                    ) : null}
                    {field.options ? (
                      <p className="text-xs text-muted-foreground">
                        Options: {field.options.map((option) => option.label).join(', ')}
                      </p>
                    ) : null}
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h4 className="text-sm font-semibold">Execution plan</h4>
              <p className="text-xs text-muted-foreground">
                {preview.plan.nodeCount} nodes · {preview.plan.edgeCount} connections
              </p>
              <ol className="mt-2 space-y-1 text-sm">
                {preview.plan.waves.map((wave, index) => (
                  <li key={index}>
                    <span className="font-medium">Wave {index + 1}: </span>
                    {wave.join(' → ')}
                  </li>
                ))}
              </ol>
              {preview.plan.generations.map((generation) => (
                <p key={generation.nodeId} className="mt-1 text-xs text-muted-foreground">
                  {generation.nodeId}: {generation.modelId} ·{' '}
                  {generation.providerId ?? 'no provider'} · {generation.capabilities.join(', ')}
                </p>
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              <Button disabled={busy} onClick={() => void add()}>
                <Upload aria-hidden /> Add App
              </Button>
              <Button
                variant="outline"
                disabled={busy}
                onClick={() => {
                  setPreview(null);
                  setContent(null);
                }}
              >
                Choose a different file
              </Button>
            </div>
          </section>
        ) : null}
      </CardContent>
    </Card>
  );
}
