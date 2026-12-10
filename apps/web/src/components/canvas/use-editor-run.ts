import { useCallback, useMemo } from 'react';
import type { CanvasGraph } from '@minkai/shared';
import { toast } from '@minkai/ui';
import { flowToGraph, type CanvasFlowEdge, type CanvasFlowNode } from './graph-state';
import type { CanvasRunView } from './run-context';
import type { CanvasRunController } from './use-canvas-run';

export interface EditorRunControls {
  run: CanvasRunController;
  selectedIds: string[];
  resetRun: () => void;
  runAll: () => void;
  runSelected: () => void;
  cancel: () => void;
  runView: CanvasRunView;
}

// Turns the editor's live flow into the graph snapshot a run submits. Selection
// is read from React Flow's selected flags so programmatic select-all and native
// modifier-click both feed Run Selected through the same source of truth.
export function useEditorRun(
  run: CanvasRunController,
  nodes: readonly CanvasFlowNode[],
  edges: readonly CanvasFlowEdge[],
): EditorRunControls {
  const selectedIds = useMemo(
    () => nodes.filter((node) => node.selected === true).map((node) => node.id),
    [nodes],
  );

  const buildRunGraph = useCallback((): CanvasGraph | null => {
    try {
      return flowToGraph(nodes, edges);
    } catch (caught) {
      toast.error(caught instanceof Error ? caught.message : 'The graph is not valid.');
      return null;
    }
  }, [nodes, edges]);

  const runAll = useCallback(() => {
    const graph = buildRunGraph();
    if (graph) void run.runAll(graph);
  }, [buildRunGraph, run]);

  const runSelected = useCallback(() => {
    if (selectedIds.length === 0) return;
    const graph = buildRunGraph();
    if (graph) void run.runSelected(graph, selectedIds);
  }, [buildRunGraph, run, selectedIds]);

  const cancel = useCallback(() => {
    void run.cancel();
  }, [run]);

  const runView = useMemo(
    () => ({ nodes: run.runState.nodes, errors: run.runState.errors }),
    [run.runState.nodes, run.runState.errors],
  );

  return {
    run,
    selectedIds,
    resetRun: run.reset,
    runAll,
    runSelected,
    cancel,
    runView,
  };
}
