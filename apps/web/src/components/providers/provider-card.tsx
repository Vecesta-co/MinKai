import { useState, type FormEvent } from 'react';
import { CheckCircle2, KeyRound, XCircle } from 'lucide-react';
import {
  configureKeyBodySchema,
  type ProviderInfo,
  type ProviderKind,
  type ProviderTestResult,
} from '@minkai/shared';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  Label,
  toast,
} from '@minkai/ui';
import { createApiClient } from '@/lib/api-client';

const KIND_LABELS: Record<ProviderKind, string> = {
  hosted: 'Hosted',
  local: 'Local',
  llm: 'LLM',
};

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Something went wrong';
}

export function ProviderCard({
  provider,
  onChanged,
}: {
  provider: ProviderInfo;
  onChanged: () => Promise<void>;
}) {
  const [apiKey, setApiKey] = useState('');
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [result, setResult] = useState<ProviderTestResult | null>(null);
  const inputId = `key-${provider.id}`;

  const save = async (key: string): Promise<void> => {
    setSaving(true);
    try {
      await createApiClient().configureKey(provider.id, key);
      toast.success('API key saved');
      setApiKey('');
      setResult(null);
      await onChanged();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  const submit = (event: FormEvent): void => {
    event.preventDefault();
    const parsed = configureKeyBodySchema.safeParse({ apiKey });
    if (!parsed.success) {
      toast.error('Enter an API key (1–512 characters).');
      return;
    }
    void save(parsed.data.apiKey);
  };

  const remove = async (): Promise<void> => {
    setSaving(true);
    try {
      await createApiClient().deleteKey(provider.id);
      toast.success('API key removed');
      setResult(null);
      await onChanged();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  const test = async (): Promise<void> => {
    setTesting(true);
    try {
      const outcome = await createApiClient().testProvider(provider.id);
      setResult(outcome);
      if (outcome.ok) toast.success('Connection OK');
      else toast.error(outcome.message ?? 'Connection failed');
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setTesting(false);
    }
  };

  return (
    <Card className="flex flex-col" role="group" aria-label={provider.displayName}>
      <CardHeader>
        <div className="flex items-start justify-between gap-2">
          <CardTitle className="text-base">{provider.displayName}</CardTitle>
          <Badge variant={provider.status === 'ready' ? 'accent' : 'destructive'}>
            {provider.status === 'ready' ? 'Ready' : 'Needs key'}
          </Badge>
        </div>
        <CardDescription>
          {KIND_LABELS[provider.kind]} · {provider.models.length}{' '}
          {provider.models.length === 1 ? 'model' : 'models'}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col gap-4">
        {provider.requiresKey ? (
          <>
            <div className="flex items-center gap-2 text-sm">
              <KeyRound aria-hidden className="size-4 text-muted-foreground" />
              {provider.key ? (
                <span className="font-mono">••••{provider.key.last4}</span>
              ) : (
                <span className="text-muted-foreground">No key configured</span>
              )}
              {provider.key && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="ml-auto"
                  disabled={saving}
                  onClick={() => void remove()}
                >
                  Remove
                </Button>
              )}
            </div>
            <form onSubmit={submit} className="flex flex-col gap-1.5">
              <Label htmlFor={inputId}>{provider.key ? 'Replace API key' : 'API key'}</Label>
              <div className="flex gap-2">
                <Input
                  id={inputId}
                  type="password"
                  autoComplete="off"
                  placeholder="Paste your key"
                  value={apiKey}
                  onChange={(event) => setApiKey(event.target.value)}
                />
                <Button type="submit" disabled={saving}>
                  {saving ? 'Saving…' : 'Save'}
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                Stored write-only. MinKai never shows the key again.
              </p>
            </form>
          </>
        ) : (
          <p className="text-sm text-muted-foreground">Runs locally — no API key needed.</p>
        )}

        <div className="mt-auto flex flex-col gap-2">
          <Button type="button" variant="outline" disabled={testing} onClick={() => void test()}>
            {testing ? 'Testing…' : 'Test connection'}
          </Button>
          {result && (
            <p
              role="status"
              className={
                result.ok
                  ? 'flex items-center gap-1.5 text-sm text-accent-foreground'
                  : 'flex items-center gap-1.5 text-sm text-destructive'
              }
            >
              {result.ok ? (
                <CheckCircle2 aria-hidden className="size-4" />
              ) : (
                <XCircle aria-hidden className="size-4" />
              )}
              {result.ok ? 'Connection OK' : (result.message ?? 'Connection failed')}
            </p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
