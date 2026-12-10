import { AlertTriangle, RefreshCw, RotateCw } from 'lucide-react';
import { Button } from '@minkai/ui';

export interface SaveBannerProps {
  conflict: boolean;
  error: string | null;
  onReload: () => void;
  onRetry: () => void;
}

// Conflict means someone else advanced the revision, so this banner never offers
// an overwrite: only a fresh GET through Reload. A failed save keeps the local
// graph and offers an explicit retry.
export function SaveBanner({ conflict, error, onReload, onRetry }: SaveBannerProps) {
  if (!conflict && error === null) return null;

  return (
    <div
      role="alert"
      data-testid="save-banner"
      className="flex flex-wrap items-center gap-3 rounded-xl border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm text-destructive"
    >
      <AlertTriangle aria-hidden className="size-4" />
      <div className="min-w-0 flex-1">
        <p className="font-medium">
          {conflict ? 'This project changed elsewhere — Reload' : 'Save failed — Retry'}
        </p>
        {!conflict && error !== null ? (
          <p className="truncate text-xs text-destructive/80" title={error}>
            {error}
          </p>
        ) : null}
      </div>
      {conflict ? (
        <Button variant="outline" size="sm" onClick={onReload}>
          <RefreshCw aria-hidden />
          Reload latest
        </Button>
      ) : (
        <Button variant="outline" size="sm" onClick={onRetry}>
          <RotateCw aria-hidden />
          Retry
        </Button>
      )}
    </div>
  );
}
