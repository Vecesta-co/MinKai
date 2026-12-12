import { nodeTypeSchema, type NodeType } from '@minkai/shared';
import { Button } from '@minkai/ui';
import { NODE_HINTS, NODE_LABELS } from './node-labels';

// Structural edits are disabled while a run executes: the server compiled the
// submitted graph snapshot, so adding nodes would leave the canvas showing
// nodes the running plan can never report on.
export function NodePalette({
  onAdd,
  disabled = false,
}: {
  onAdd: (type: NodeType) => void;
  disabled?: boolean;
}) {
  return (
    <aside
      aria-label="Node palette"
      className="flex w-56 shrink-0 flex-col gap-2 rounded-xl border bg-card p-3"
    >
      <h2 className="text-sm font-semibold">Add a node</h2>
      <p className="text-xs text-muted-foreground">
        {disabled
          ? 'Editing is paused while the graph runs.'
          : 'Types and ports come from the shared graph schema.'}
      </p>
      <div className="flex flex-col gap-1.5">
        {nodeTypeSchema.options.map((type) => (
          <Button
            key={type}
            variant="outline"
            size="sm"
            className="justify-start"
            disabled={disabled}
            onClick={() => onAdd(type)}
          >
            <span className="flex flex-col items-start">
              <span>{NODE_LABELS[type]}</span>
              <span className="text-[10px] font-normal text-muted-foreground">
                {NODE_HINTS[type]}
              </span>
            </span>
          </Button>
        ))}
      </div>
    </aside>
  );
}
