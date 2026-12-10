import { useCallback, useMemo, useState } from 'react';
import type { OnSelectionChangeParams } from '@xyflow/react';
import type { CanvasGraph } from '@minkai/shared';
import { toast } from '@minkai/ui';
import { flowToGraph, type CanvasFlowEdge, type CanvasFlowNode } from './graph-state';
import type { CanvasRunView } from './run-context';
import { useCanvasRun } from './use-canvas-run';

export interface EditorRunControls {
  run: ReturnType<typeof useCanvasRun>;
  selectedIds: string[];
  clearSelection: () => void;
  resetRun: () => void;
  runAll: () => void;
  runSelected: () => void;
  cancel: () => void;
  runView: CanvasRunView;
  handleSelectionChange: (params: OnSelectionChangeParams<CanvasFlowNode, CanvasFlowEdge>) => void;
}

// Turns the editor's live flow into the graph snapshot a run submits, and keeps
// the transient selection/status plumbing out of the component body.
export function useEditorRun(
  nodes: readonly CanvasFlowNode[],
  edges: readonly CanvasFlowEdge[],
): EditorRunControls {
  const run = useCanvasRun();
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const clearSelection = useCallback(() => setSelectedIds([]), []);
  const handleSelectionChange = useCallback(
    (params: OnSelectionChangeParams<CanvasFlowNode, CanvasFlowEdge>) => {
      setSelectedIds(params.nodes.map((node) => node.id));
    },
    [],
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
    clearSelection,
    resetRun: run.reset,
    runAll,
    runSelected,
    cancel,
    runView,
    handleSelectionChange,
  };
}
