import { createContext, useContext } from 'react';
import type { NodeRunState } from './run-state';

// Run state lives beside the React Flow node data, not inside it: node data is
// persisted in the project graph and must never carry transient run status.
export interface CanvasRunView {
  nodes: Record<string, NodeRunState>;
  errors: Record<string, string>;
}

export const EMPTY_RUN_VIEW: CanvasRunView = { nodes: {}, errors: {} };

export const CanvasRunContext = createContext<CanvasRunView>(EMPTY_RUN_VIEW);

export function useNodeRun(id: string): { status: NodeRunState; error: string | null } {
  const view = useContext(CanvasRunContext);
  return {
    status: view.nodes[id] ?? 'idle',
    error: view.errors[id] ?? null,
  };
}
