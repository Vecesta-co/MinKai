import { useState } from 'react';
import { RefreshCw } from 'lucide-react';
import type { ProviderSettings } from '@minkai/shared';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Skeleton,
  toast,
} from '@minkai/ui';
import { useComfyStatus } from '@/lib/use-comfy-status';
import { ComfyReadiness } from './comfy-readiness';
import { ComfySettingsForm } from './comfy-settings-form';

const DEFAULT_BASE_URL = 'http://127.0.0.1:8188';

function vramLabel(bytes: number | null): string {
  if (bytes === null) return 'shared memory';
  return `${(bytes / 1024 ** 3).toFixed(1)} GB VRAM`;
}

export function ComfyPanel() {
  const { status, settings, loading, error, reload, saveSettings } = useComfyStatus();
  const [saving, setSaving] = useState(false);

  const save = async (next: ProviderSettings): Promise<void> => {
    setSaving(true);
    try {
      await saveSettings(next);
      toast.success('ComfyUI settings saved');
    } catch (caught) {
      toast.error(caught instanceof Error ? caught.message : 'Could not save settings');
    } finally {
      setSaving(false);
    }
  };

  const reachable = status?.reachable ?? false;

  return (
    <Card role="region" aria-label="Local ComfyUI">
      <CardHeader>
        <div className="flex items-start justify-between gap-2">
          <CardTitle className="text-base">Local ComfyUI</CardTitle>
          {loading ? null : (
            <Badge variant={reachable ? 'accent' : 'destructive'}>
              {reachable ? 'Connected' : 'Not reachable'}
            </Badge>
          )}
        </div>
        <CardDescription>
          Run workflows on your own ComfyUI over HTTP/WebSocket. MinKai never downloads weights or
          bundles any — you install the models yourself.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        <ComfySettingsForm
          initial={settings}
          defaultBaseUrl={status?.baseUrl ?? DEFAULT_BASE_URL}
          saving={saving}
          onSave={(next) => void save(next)}
        />

        {loading ? (
          <Skeleton className="h-24" />
        ) : error ? (
          <div
            role="alert"
            className="rounded-lg border border-destructive/40 p-3 text-sm text-destructive"
          >
            {error}
          </div>
        ) : reachable && status ? (
          <div className="flex flex-col gap-4">
            <dl className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-3">
              <div>
                <dt className="text-xs text-muted-foreground">Version</dt>
                <dd className="font-medium">{status.version ?? 'unknown'}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Nodes</dt>
                <dd className="font-medium">{status.nodeCount}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Devices</dt>
                <dd className="font-medium">
                  {status.devices.length === 0
                    ? 'none reported'
                    : status.devices
                        .map((device) => `${device.name} (${vramLabel(device.vramTotalBytes)})`)
                        .join(', ')}
                </dd>
              </div>
            </dl>
            <ComfyReadiness templates={status.templates} />
          </div>
        ) : (
          <div className="flex flex-col gap-2 rounded-lg border border-dashed p-4">
            <h4 className="text-sm font-semibold">Install ComfyUI to generate locally</h4>
            <p className="whitespace-pre-line text-sm text-muted-foreground">
              {status?.installGuide ?? 'Start ComfyUI, then check the connection again.'}
            </p>
            {status?.error ? <p className="text-xs text-destructive">{status.error}</p> : null}
          </div>
        )}

        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="self-start"
          disabled={loading}
          onClick={() => void reload()}
        >
          <RefreshCw aria-hidden />
          Check connection
        </Button>
      </CardContent>
    </Card>
  );
}
