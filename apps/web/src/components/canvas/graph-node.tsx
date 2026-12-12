import { Handle, Position, type NodeProps } from '@xyflow/react';
import { portsForNode } from '@minkai/shared';
import { cn } from '@minkai/ui';
import { NODE_LABELS } from './node-labels';
import type { CanvasFlowNode } from './graph-state';
import { useNodeRun } from './run-context';
import { compactNodeError, type NodeRunState } from './run-state';

const STATUS_STYLES: Record<Exclude<NodeRunState, 'idle'>, string> = {
  queued: 'border-border bg-muted text-muted-foreground',
  running: 'border-ring/50 bg-ring/10 text-foreground animate-pulse',
  success: 'border-primary/40 bg-primary/10 text-primary',
  failed: 'border-destructive/40 bg-destructive/10 text-destructive',
  skipped: 'border-border bg-transparent text-muted-foreground',
  canceled: 'border-accent-foreground/30 bg-accent text-accent-foreground',
};

function shorten(text: string, max = 64): string {
  return text.length <= max ? text : `${text.slice(0, max - 1)}…`;
}

// A compact, readable summary without knowing every node's config schema. The
// compiler is the authority on whether params are valid.
function summarize(data: Record<string, unknown>): string {
  const text = data.text;
  if (typeof text === 'string' && text.trim().length > 0) return shorten(text);
  const modelId = data.modelId;
  if (typeof modelId === 'string') return modelId;
  const entries = Object.entries(data).filter(
    (entry): entry is [string, string | number] =>
      typeof entry[1] === 'string' || typeof entry[1] === 'number',
  );
  if (entries.length === 0) return 'No parameters yet';
  return entries
    .slice(0, 2)
    .map(([key, value]) => `${key}: ${String(value)}`)
    .join(' · ');
}

function handleTop(index: number, total: number): string {
  return `${((index + 1) / (total + 1)) * 100}%`;
}

export function GraphNode({ id, type, data, selected }: NodeProps<CanvasFlowNode>) {
  const ports = portsForNode({ id, type, position: { x: 0, y: 0 }, data });
  const inputs = Object.entries(ports.inputs);
  const outputs = Object.entries(ports.outputs);
  const { status, error } = useNodeRun(id);
  const failedError = status === 'failed' && error !== null ? compactNodeError(error) : null;
  const tooltip =
    failedError ?? (status === 'canceled' ? 'Stopped when the run was cancelled' : null);
  const statusLabel =
    failedError !== null
      ? `Failed: ${failedError}`
      : status === 'canceled'
        ? 'Canceled'
        : `Status ${status}`;

  return (
    <div
      aria-label={`Node ${NODE_LABELS[type]}`}
      className={cn(
        'min-w-48 rounded-xl border bg-card px-3 py-2 text-card-foreground shadow-sm',
        selected ? 'ring-2 ring-primary' : null,
      )}
    >
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-sm font-semibold">{NODE_LABELS[type]}</h3>
        <div className="flex items-center gap-2">
          {status === 'idle' ? null : (
            <span
              data-testid={`node-status-${id}`}
              data-status={status}
              role="status"
              title={tooltip ?? undefined}
              aria-label={statusLabel}
              className={cn(
                'rounded-full border px-2 py-0.5 text-[10px] font-medium',
                STATUS_STYLES[status],
              )}
            >
              {status}
            </span>
          )}
          <span className="text-[10px] uppercase tracking-wide text-muted-foreground">{type}</span>
        </div>
      </div>
      <p className="mt-1 max-w-56 truncate text-xs text-muted-foreground">{summarize(data)}</p>

      <div className="mt-2 flex justify-between gap-6 text-[10px] text-muted-foreground">
        <ul aria-label="Input ports" className="space-y-1">
          {inputs.map(([name, portType]) => (
            <li key={name}>
              {name} · {portType}
            </li>
          ))}
        </ul>
        <ul aria-label="Output ports" className="space-y-1 text-right">
          {outputs.map(([name, portType]) => (
            <li key={name}>
              {portType} · {name}
            </li>
          ))}
        </ul>
      </div>

      {inputs.map(([name], index) => (
        <Handle
          key={`in-${name}`}
          id={name}
          type="target"
          position={Position.Left}
          style={{ top: handleTop(index, inputs.length) }}
          aria-label={`${name} input`}
        />
      ))}
      {outputs.map(([name], index) => (
        <Handle
          key={`out-${name}`}
          id={name}
          type="source"
          position={Position.Right}
          style={{ top: handleTop(index, outputs.length) }}
          aria-label={`${name} output`}
        />
      ))}
    </div>
  );
}
