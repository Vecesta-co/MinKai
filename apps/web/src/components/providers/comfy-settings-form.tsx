import { useState, type FormEvent } from 'react';
import type { ProviderSettings } from '@minkai/shared';
import { Button, Input, Label } from '@minkai/ui';

// Connection settings only. The auth header VALUE is a secret stored write-only
// through the provider key flow; here the user names the header (e.g. Authorization).
export function ComfySettingsForm({
  initial,
  defaultBaseUrl,
  saving,
  onSave,
}: {
  initial: ProviderSettings;
  defaultBaseUrl: string;
  saving: boolean;
  onSave: (settings: ProviderSettings) => void;
}) {
  const [baseUrl, setBaseUrl] = useState(initial.baseUrl ?? defaultBaseUrl);
  const [authHeaderName, setAuthHeaderName] = useState(initial.authHeaderName ?? '');

  const submit = (event: FormEvent): void => {
    event.preventDefault();
    const trimmedUrl = baseUrl.trim();
    const trimmedHeader = authHeaderName.trim();
    onSave({
      baseUrl: trimmedUrl.length > 0 ? trimmedUrl : defaultBaseUrl,
      authHeaderName: trimmedHeader.length > 0 ? trimmedHeader : undefined,
    });
  };

  return (
    <form
      onSubmit={submit}
      className="flex flex-col gap-3"
      aria-label="ComfyUI connection settings"
    >
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="comfy-base-url">Base URL</Label>
        <Input
          id="comfy-base-url"
          value={baseUrl}
          placeholder={defaultBaseUrl}
          autoComplete="off"
          onChange={(event) => setBaseUrl(event.target.value)}
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="comfy-auth-header">Auth header name (optional)</Label>
        <Input
          id="comfy-auth-header"
          value={authHeaderName}
          placeholder="Authorization"
          autoComplete="off"
          onChange={(event) => setAuthHeaderName(event.target.value)}
        />
        <p className="text-xs text-muted-foreground">
          Set the header name here, then store its value as the ComfyUI API key. MinKai never shows
          it again.
        </p>
      </div>
      <Button type="submit" variant="outline" className="self-start" disabled={saving}>
        {saving ? 'Saving…' : 'Save settings'}
      </Button>
    </form>
  );
}
