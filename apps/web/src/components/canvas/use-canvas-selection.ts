import { useCallback, useRef } from 'react';
import type { CanvasGraph } from '@minkai/shared';
import { copySelection as copySubgraph, pasteClipboard, type Clipboard } from './clipboard';
import { disconnect, removeNodes, type CanvasFlowEdge, type CanvasFlowNode } from './graph-state';

export interface CanvasSelectionOptions {
  isRunning: boolean;
  nodesRef: { current: readonly CanvasFlowNode[] };
  edgesRef: { current: readonly CanvasFlowEdge[] };
  currentGraph: () => CanvasGraph | null;
  commit: (next: CanvasGraph, selectedIds?: readonly string[]) => boolean;
}

export interface CanvasSelectionControls {
  deleteSelection: () => boolean;
  copySelection: () => boolean;
  paste: () => boolean;
  resetClipboard: () => void;
}

// Selection actions read React Flow's own `selected` flags instead of a parallel
// selection store, and a paste is a single commit so it becomes one undo step.
export function useCanvasSelection({
  isRunning,
  nodesRef,
  edgesRef,
  currentGraph,
  commit,
}: CanvasSelectionOptions): CanvasSelectionControls {
  const clipboardRef = useRef<Clipboard>({ nodes: [], edges: [] });

  const deleteSelection = useCallback((): boolean => {
    if (isRunning) return false;
    const selectedNodes = nodesRef.current.filter((node) => node.selected === true);
    const selectedEdges = edgesRef.current.filter((edge) => edge.selected === true);
    if (selectedNodes.length === 0 && selectedEdges.length === 0) return false;
    const graph = currentGraph();
    if (!graph) return false;
    // Removing nodes also drops their incident edges; explicitly selected edges
    // are removed on top so a mixed selection is still one history entry.
    let next =
      selectedNodes.length > 0
        ? removeNodes(
            graph,
            selectedNodes.map((node) => node.id),
          )
        : graph;
    for (const edge of selectedEdges) next = disconnect(next, edge.id);
    return commit(next);
  }, [commit, currentGraph, edgesRef, isRunning, nodesRef]);

  const copySelection = useCallback((): boolean => {
    const selected = nodesRef.current
      .filter((node) => node.selected === true)
      .map((node) => node.id);
    if (selected.length === 0) return false;
    const graph = currentGraph();
    if (!graph) return false;
    clipboardRef.current = copySubgraph(graph, selected);
    return clipboardRef.current.nodes.length > 0;
  }, [currentGraph, nodesRef]);

  const paste = useCallback((): boolean => {
    if (isRunning) return false;
    const graph = currentGraph();
    if (!graph) return false;
    const result = pasteClipboard(graph, clipboardRef.current);
    return result === null ? false : commit(result.graph, result.pastedNodeIds);
  }, [commit, currentGraph, isRunning]);

  const resetClipboard = useCallback((): void => {
    clipboardRef.current = { nodes: [], edges: [] };
  }, []);

  return { deleteSelection, copySelection, paste, resetClipboard };
}
