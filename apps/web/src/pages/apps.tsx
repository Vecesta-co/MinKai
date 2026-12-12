import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { LayoutGrid, RefreshCw, Search, Upload } from 'lucide-react';
import { serializeApp, type AppRecord, type AppSummary } from '@minkai/shared';
import { Button, Card, CardContent, EmptyState, Input, Skeleton, toast } from '@minkai/ui';
import { AppCard } from '@/components/apps/app-card';
import { AppImportPanel } from '@/components/apps/app-import-panel';
import { AppRunner } from '@/components/apps/app-runner';
import { downloadFile } from '@/lib/download-file';
import { createPhase8ApiClient } from '@/lib/phase8-api';

export function AppsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedId = searchParams.get('app');
  const [apps, setApps] = useState<AppSummary[]>([]);
  const [record, setRecord] = useState<AppRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [recordLoading, setRecordLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [tag, setTag] = useState('');
  const [importing, setImporting] = useState(false);

  const load = useCallback(async (): Promise<void> => {
    setLoading(true);
    setError(null);
    try {
      setApps(await createPhase8ApiClient().apps());
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not load Apps.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!selectedId) {
      setRecord(null);
      return;
    }
    let active = true;
    setRecordLoading(true);
    setError(null);
    createPhase8ApiClient()
      .app(selectedId)
      .then((loaded) => {
        if (active) setRecord(loaded);
      })
      .catch((caught: unknown) => {
        if (active) setError(caught instanceof Error ? caught.message : 'Could not load this App.');
      })
      .finally(() => {
        if (active) setRecordLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selectedId]);

  const tags = useMemo(() => [...new Set(apps.flatMap((app) => app.tags))].sort(), [apps]);
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return apps.filter((app) => {
      if (category && app.category !== category) return false;
      if (tag && !app.tags.includes(tag)) return false;
      return (
        !needle ||
        [app.name, app.description, ...app.tags].some((value) =>
          value.toLowerCase().includes(needle),
        )
      );
    });
  }, [apps, category, query, tag]);

  function open(id: string): void {
    const next = new URLSearchParams();
    next.set('app', id);
    setSearchParams(next);
  }

  function back(): void {
    setSearchParams({});
    setRecord(null);
  }

  async function exportApp(app: AppSummary): Promise<void> {
    try {
      const loaded = await createPhase8ApiClient().app(app.id);
      downloadFile(`${loaded.definition.id}.minkai-app.json`, serializeApp(loaded.definition));
    } catch (caught) {
      toast.error(caught instanceof Error ? caught.message : 'Could not export this App.');
    }
  }

  async function remove(app: AppSummary): Promise<void> {
    if (!window.confirm(`Delete “${app.name}”? This cannot be undone.`)) return;
    try {
      await createPhase8ApiClient().removeApp(app.id);
      toast.success(`Deleted “${app.name}”.`);
      await load();
    } catch (caught) {
      toast.error(caught instanceof Error ? caught.message : 'Could not delete this App.');
    }
  }

  if (selectedId) {
    if (recordLoading) return <Skeleton className="h-80 w-full" aria-label="Loading App" />;
    if (record) return <AppRunner key={record.definition.id} record={record} onBack={back} />;
    return (
      <Card className="max-w-xl">
        <CardContent className="flex flex-col gap-4 pt-6">
          <p role="alert" className="text-sm text-destructive">
            {error ?? 'This App could not be found.'}
          </p>
          <Button variant="outline" className="self-start" onClick={back}>
            Back to Apps
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h2 className="text-lg font-semibold">Apps</h2>
          <p className="text-sm text-muted-foreground">
            Start with a built-in Demo App, or publish a Studio setup as a small, shareable form.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="ghost" size="icon" aria-label="Refresh Apps" onClick={() => void load()}>
            <RefreshCw aria-hidden />
          </Button>
          <Button variant="outline" onClick={() => setImporting((value) => !value)}>
            <Upload aria-hidden /> Import App
          </Button>
        </div>
      </div>
      {importing ? (
        <AppImportPanel
          onClose={() => setImporting(false)}
          onImported={(imported) => {
            setImporting(false);
            toast.success(`Imported “${imported.definition.name}”.`);
            void load();
            open(imported.definition.id);
          }}
        />
      ) : null}
      <div className="flex flex-wrap gap-2">
        <div className="relative min-w-48 flex-1">
          <Search
            aria-hidden
            className="pointer-events-none absolute left-2 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            aria-label="Search Apps"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search Apps…"
            className="pl-8"
          />
        </div>
        <select
          aria-label="App category"
          value={category}
          onChange={(event) => setCategory(event.target.value)}
          className="h-9 rounded-md border border-input bg-background px-3 text-sm"
        >
          <option value="">All categories</option>
          <option value="image">Image</option>
          <option value="video">Video</option>
          <option value="utility">Utility</option>
        </select>
        <select
          aria-label="App tag"
          value={tag}
          onChange={(event) => setTag(event.target.value)}
          className="h-9 rounded-md border border-input bg-background px-3 text-sm"
        >
          <option value="">All tags</option>
          {tags.map((entry) => (
            <option key={entry} value={entry}>
              {entry}
            </option>
          ))}
        </select>
      </div>
      {error ? (
        <div
          role="alert"
          className="rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive"
        >
          {error}
        </div>
      ) : null}
      {loading ? (
        <div
          className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3"
          role="status"
          aria-label="Loading Apps"
        >
          {Array.from({ length: 6 }).map((_, index) => (
            <Skeleton key={index} className="h-56" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={LayoutGrid}
          title="No Apps found"
          description="Try a different search or filter. Built-in Demo Apps are available on a fresh install."
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((app) => (
            <AppCard
              key={app.id}
              app={app}
              onOpen={() => open(app.id)}
              onExport={() => void exportApp(app)}
              onDelete={() => void remove(app)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
