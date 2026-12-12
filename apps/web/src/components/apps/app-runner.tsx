import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Download, Loader2, Play } from 'lucide-react';
import { buildAppForm, serializeApp, type AppRecord, type AppRunStatus } from '@minkai/shared';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle } from '@minkai/ui';
import { appFieldInputValue, initialAppValues, validateAppValues } from '@/lib/app-form';
import { downloadFile } from '@/lib/download-file';
import { createPhase8ApiClient } from '@/lib/phase8-api';
import { AppForm } from './app-form';
import { AppResults } from './app-results';

export function AppRunner({ record, onBack }: { record: AppRecord; onBack: () => void }) {
  const app = record.definition;
  const fields = useMemo(() => buildAppForm(app), [app]);
  const [values, setValues] = useState(() => initialAppValues(fields));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [runId, setRunId] = useState<string | null>(null);
  const [status, setStatus] = useState<AppRunStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [canceling, setCanceling] = useState(false);

  useEffect(() => {
    if (!runId) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const api = createPhase8ApiClient();
    const poll = async (): Promise<void> => {
      try {
        const next = await api.appRunStatus(app.id, runId);
        if (!active) return;
        setStatus(next);
        setError(null);
        if (next.status === 'running') timer = setTimeout(() => void poll(), 500);
      } catch (caught) {
        if (active)
          setError(caught instanceof Error ? caught.message : 'Could not check this App run.');
      }
    };
    void poll();
    return () => {
      active = false;
      if (timer) clearTimeout(timer);
    };
  }, [app.id, runId]);

  function change(id: string, raw: unknown): void {
    const field = fields.find((candidate) => candidate.id === id);
    if (!field) return;
    const value = typeof raw === 'string' ? appFieldInputValue(field, raw) : raw;
    setValues((current) => {
      const next = { ...current };
      if (value === undefined) delete next[id];
      else next[id] = value;
      return next;
    });
    setErrors((current) => {
      const next = { ...current };
      delete next[id];
      return next;
    });
  }

  async function run(): Promise<void> {
    const issues = validateAppValues(fields, values);
    setErrors(issues);
    if (Object.keys(issues).length > 0) return;
    setBusy(true);
    setError(null);
    setStatus(null);
    try {
      const accepted = await createPhase8ApiClient().runApp(app.id, values);
      setRunId(accepted.runId);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not start this App.');
    } finally {
      setBusy(false);
    }
  }

  async function cancel(): Promise<void> {
    if (!runId) return;
    setCanceling(true);
    try {
      await createPhase8ApiClient().cancelAppRun(app.id, runId);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not cancel this App run.');
    } finally {
      setCanceling(false);
    }
  }

  const running = status?.status === 'running';

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-5">
      <Button variant="ghost" size="sm" className="self-start" onClick={onBack}>
        <ArrowLeft aria-hidden /> All Apps
      </Button>
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-2xl font-semibold tracking-tight">{app.name}</h2>
          <Badge variant="secondary">{record.source}</Badge>
        </div>
        <p className="text-sm text-muted-foreground">{app.description}</p>
        <Button
          variant="outline"
          size="sm"
          className="self-start"
          onClick={() => downloadFile(`${app.id}.minkai-app.json`, serializeApp(app))}
        >
          <Download aria-hidden /> Export App
        </Button>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Make it yours</CardTitle>
        </CardHeader>
        <CardContent>
          <AppForm
            appId={app.id}
            fields={fields}
            values={values}
            errors={errors}
            disabled={busy || running}
            onChange={change}
            onSubmit={() => void run()}
          />
        </CardContent>
      </Card>
      {error ? (
        <div
          role="alert"
          className="rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive"
        >
          {error}
        </div>
      ) : null}
      {busy || running ? (
        <Card>
          <CardContent className="flex flex-wrap items-center gap-3 p-4" role="status">
            <Loader2 aria-hidden className="size-4 animate-spin" />
            <span className="text-sm">
              {busy ? 'Starting App…' : 'Running App through the job engine…'}
            </span>
            {running ? (
              <Button
                variant="outline"
                size="sm"
                disabled={canceling}
                onClick={() => void cancel()}
              >
                {canceling ? 'Canceling…' : 'Cancel'}
              </Button>
            ) : null}
          </CardContent>
        </Card>
      ) : null}
      {status?.status === 'finished' ? <AppResults result={status.result} /> : null}
      {status?.status === 'finished' && status.result.status !== 'succeeded' ? (
        <Button className="self-start" onClick={() => void run()}>
          <Play aria-hidden /> Retry
        </Button>
      ) : null}
    </div>
  );
}
