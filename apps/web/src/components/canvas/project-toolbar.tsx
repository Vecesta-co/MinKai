import { ListChecks, Play, RefreshCw, Save, Square } from 'lucide-react';
import { Badge, Button } from '@minkai/ui';
import {
  runSummary,
  runToolbarFlags,
  type CanvasRunState,
} from './run-state';

export interface ProjectRunControls {
  state: CanvasRunState;
  nodeCount: number;
  selectedCount: number;
  onRunAll: () => void;
  onRunSelected: () => void;
  onCancel: () => void;
}

export interface ProjectToolbarProps {
  projectName: string;
  revision: number;
  dirty: boolean;
  saving: boolean;
  canSave: boolean;
  status: string;
  run: ProjectRunControls;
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
  run,
  onSave,
  onReload,
}: ProjectToolbarProps) {
  const flags = runToolbarFlags(run.state, {
    nodeCount: run.nodeCount,
    selectedCount: run.selectedCount,
  });
  const running = run.state.lifecycle === 'running';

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
      <p
        data-testid="run-status"
        aria-live="polite"
        className="text-xs text-muted-foreground"
        title="Run Selected executes the selection and the upstream nodes it depends on; every other node is skipped."
      >
        {runSummary(run.state)}
      </p>
      {run.selectedCount > 0 && !running ? (
        <p className="basis-full text-[10px] text-muted-foreground">
          Run Selected includes the upstream nodes the selection depends on; every other node is
          skipped.
        </p>
      ) : null}
      <div className="ml-auto flex items-center gap-2">
        <Button
          data-testid="run-all"
          size="sm"
          onClick={run.onRunAll}
          disabled={!flags.runAll}
        >
          <Play aria-hidden />
          Run All
        </Button>
        <Button
          data-testid="run-selected"
          variant="outline"
          size="sm"
          onClick={run.onRunSelected}
          disabled={!flags.runSelected}
          title="Runs the selected nodes and the upstream nodes they depend on. Everything else is skipped."
        >
          <ListChecks aria-hidden />
          Run Selected
        </Button>
        <Button
          data-testid="cancel-run"
          variant="destructive"
          size="sm"
          onClick={run.onCancel}
          disabled={!flags.cancel}
        >
          <Square aria-hidden />
          Cancel
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={onReload}
          disabled={saving || running}
          title={running ? 'Reload is disabled while a run is executing.' : undefined}
        >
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
