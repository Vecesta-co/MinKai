import { RefreshCw, Save } from 'lucide-react';
import { Badge, Button } from '@minkai/ui';

export interface ProjectToolbarProps {
  projectName: string;
  revision: number;
  dirty: boolean;
  saving: boolean;
  canSave: boolean;
  status: string;
  onSave: () => void;
  onReload: () => void;
}

export function ProjectToolbar({
  projectName,
  revision,
  dirty,
  saving,
  canSave,
  status,
  onSave,
  onReload,
}: ProjectToolbarProps) {
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-xl border bg-card px-3 py-2">
      <div className="min-w-0">
        <h2 className="truncate text-sm font-semibold">{projectName || 'Untitled project'}</h2>
        <p className="text-xs text-muted-foreground" aria-live="polite">
          {status}
          {dirty ? ' · unsaved changes' : null}
        </p>
      </div>
      <Badge variant="secondary">revision {revision}</Badge>
      <div className="ml-auto flex items-center gap-2">
        <Button variant="outline" size="sm" onClick={onReload} disabled={saving}>
          <RefreshCw aria-hidden />
          Reload
        </Button>
        <Button size="sm" onClick={onSave} disabled={!canSave || saving}>
          <Save aria-hidden />
          {saving ? 'Saving…' : 'Save'}
        </Button>
      </div>
    </div>
  );
}
