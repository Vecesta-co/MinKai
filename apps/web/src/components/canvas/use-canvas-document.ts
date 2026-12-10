import { useCallback, useMemo, useRef, useState } from 'react';
import {
  useEdgesState,
  useNodesState,
  type Connection,
  type EdgeChangeset,
  type NodeChangeset,
  type OnNodeDrag,
} from '@xyflow/react';
import type { CanvasGraph, NodeType } from '@minkai/shared';
import { toast } from '@minkai/ui';
import {
  addNode as addNodeToGraph,
  connect as connectGraph,
  emptyGraph,
  flowToGraph,
  graphToFlow,
  updateNodeData,
  withDragPositions,
  type CanvasFlowEdge,
  type CanvasFlowNode,
} from './graph-state';
import {
  canRedo as historyCanRedo,
  canUndo as historyCanUndo,
  push as pushHistory,
  redo as redoHistory,
  reset as resetHistory,
  undo as undoHistory,
  type HistoryState,
} from './history-state';
import { useCanvasSelection } from './use-canvas-selection';

export interface GraphRef {
  current: CanvasGraph;
}

export interface CanvasDocumentOptions {
  isRunning: boolean;
  graphRef: GraphRef;
  /** Called after a committed change; autosave debounces from here. */
  onCommit: () => void;
}

// Owns the editable flow array, the undo stack, and the clipboard. Mutations
// build the next persisted CanvasGraph first and only then publish flow nodes;
// selection is derived from React Flow's own selected flags, never duplicated.
export interface CanvasDocumentControls {
  nodes: CanvasFlowNode[];
  edges: CanvasFlowEdge[];
  onNodesChange: (changes: NodeChangeset<CanvasFlowNode>) => void;
  onEdgesChange: (changes: EdgeChangeset<CanvasFlowEdge>) => void;
  onNodeDragStart: OnNodeDrag<CanvasFlowNode>;
  onNodeDragStop: OnNodeDrag<CanvasFlowNode>;
  addNode: (type: NodeType) => void;
  connect: (connection: Connection) => void;
  deleteSelection: () => boolean;
  copySelection: () => boolean;
  paste: () => boolean;
  selectAll: () => void;
  clearSelection: () => void;
  undo: () => boolean;
  redo: () => boolean;
  updateData: (id: string, patch: Record<string, unknown>) => boolean;
  canUndo: boolean;
  canRedo: boolean;
  load: (graph: CanvasGraph) => void;
}

function sameGraph(left: CanvasGraph, right: CanvasGraph): boolean {
  return JSON.stringify(left) === JSON.stringify(right);
}

function errorMessage(caught: unknown): string {
  return caught instanceof Error ? caught.message : 'The graph is not valid.';
}

export function useCanvasDocument({
  isRunning,
  graphRef,
  onCommit,
}: CanvasDocumentOptions): CanvasDocumentControls {
  const [nodes, setNodes, applyNodesChange] = useNodesState<CanvasFlowNode>([]);
  const [edges, setEdges, applyEdgesChange] = useEdgesState<CanvasFlowEdge>([]);
  const historyRef = useRef<HistoryState<CanvasGraph>>(resetHistory(emptyGraph()));
  const [historyVersion, setHistoryVersion] = useState(0);
  const dragStartRef = useRef<CanvasGraph | null>(null);

  // Shortcut callbacks outlive a render, so read the current arrays through refs.
  const nodesRef = useRef(nodes);
  nodesRef.current = nodes;
  const edgesRef = useRef(edges);
  edgesRef.current = edges;

  const bumpHistory = useCallback(() => setHistoryVersion((version) => version + 1), []);

  const applyGraph = useCallback(
    (graph: CanvasGraph, selectedIds: readonly string[] = []): void => {
      const flow = graphToFlow(graph);
      const selected = new Set(selectedIds);
      setNodes(
        flow.nodes.map((node) => (selected.has(node.id) ? { ...node, selected: true } : node)),
      );
      setEdges(flow.edges);
      graphRef.current = graph;
    },
    [graphRef, setEdges, setNodes],
  );

  const currentGraph = useCallback((): CanvasGraph | null => {
    try {
      return flowToGraph(nodesRef.current, edgesRef.current);
    } catch (caught) {
      toast.error(errorMessage(caught));
      return null;
    }
  }, []);

  const commit = useCallback(
    (next: CanvasGraph, selectedIds?: readonly string[]): boolean => {
      const previous = graphRef.current;
      if (sameGraph(previous, next)) return false;
      historyRef.current = pushHistory(historyRef.current, previous);
      bumpHistory();
      applyGraph(next, selectedIds);
      onCommit();
      return true;
    },
    [applyGraph, bumpHistory, graphRef, onCommit],
  );

  const selection = useCanvasSelection({
    isRunning,
    nodesRef,
    edgesRef,
    currentGraph,
    commit,
  });
  const resetClipboard = selection.resetClipboard;

  const load = useCallback(
    (graph: CanvasGraph): void => {
      historyRef.current = resetHistory(graph);
      bumpHistory();
      dragStartRef.current = null;
      resetClipboard();
      applyGraph(graph);
    },
    [applyGraph, bumpHistory, resetClipboard],
  );

  const onNodesChange = useCallback(
    (changes: NodeChangeset<CanvasFlowNode>): void => {
      // Position changes are applied for the drag preview; only drag stop commits
      // them to history and autosave.
      applyNodesChange(changes);
    },
    [applyNodesChange],
  );

  const onEdgesChange = useCallback(
    (changes: EdgeChangeset<CanvasFlowEdge>): void => {
      applyEdgesChange(changes);
    },
    [applyEdgesChange],
  );

  const onNodeDragStart = useCallback<OnNodeDrag<CanvasFlowNode>>(() => {
    dragStartRef.current = graphRef.current;
  }, [graphRef]);

  const onNodeDragStop = useCallback<OnNodeDrag<CanvasFlowNode>>(
    (_event, _node, draggedNodes) => {
      const start = dragStartRef.current;
      dragStartRef.current = null;
      if (isRunning || start === null) return;
      // Build from the full live array so edges never reference a node missing
      // from the commit; the drag payload only carries the moved nodes.
      const merged = withDragPositions(nodesRef.current, draggedNodes);
      try {
        commit(flowToGraph(merged, edgesRef.current));
      } catch (caught) {
        toast.error(errorMessage(caught));
      }
    },
    [commit, isRunning],
  );

  const addNode = useCallback(
    (type: NodeType): void => {
      if (isRunning) return;
      const graph = currentGraph();
      if (!graph) return;
      commit(addNodeToGraph(graph, type));
    },
    [commit, currentGraph, isRunning],
  );

  const connect = useCallback(
    (connection: Connection): void => {
      if (isRunning) return;
      const { source, target, sourceHandle, targetHandle } = connection;
      if (!sourceHandle || !targetHandle) {
        toast.error('Connect a typed output to a typed input.');
        return;
      }
      const graph = currentGraph();
      if (!graph) return;
      const result = connectGraph(graph, {
        source,
        sourcePort: sourceHandle,
        target,
        targetPort: targetHandle,
      });
      if (!result.ok) {
        toast.error(result.reason);
        return;
      }
      commit(result.graph);
    },
    [commit, currentGraph, isRunning],
  );

  const selectAll = useCallback((): void => {
    setNodes((current) => current.map((node) => ({ ...node, selected: true })));
    setEdges((current) => current.map((edge) => ({ ...edge, selected: true })));
  }, [setEdges, setNodes]);

  const clearSelection = useCallback((): void => {
    setNodes((current) => current.map((node) => ({ ...node, selected: false })));
    setEdges((current) => current.map((edge) => ({ ...edge, selected: false })));
  }, [setEdges, setNodes]);

  const undo = useCallback((): boolean => {
    if (isRunning) return false;
    const graph = currentGraph();
    if (!graph) return false;
    const move = undoHistory(historyRef.current, graph);
    if (move === null) return false;
    historyRef.current = move.history;
    bumpHistory();
    applyGraph(move.value);
    onCommit();
    return true;
  }, [applyGraph, bumpHistory, currentGraph, isRunning, onCommit]);

  const redo = useCallback((): boolean => {
    if (isRunning) return false;
    const graph = currentGraph();
    if (!graph) return false;
    const move = redoHistory(historyRef.current, graph);
    if (move === null) return false;
    historyRef.current = move.history;
    bumpHistory();
    applyGraph(move.value);
    onCommit();
    return true;
  }, [applyGraph, bumpHistory, currentGraph, isRunning, onCommit]);

  const updateData = useCallback(
    (id: string, patch: Record<string, unknown>): boolean => {
      if (isRunning) return false;
      const graph = currentGraph();
      if (!graph || !graph.nodes.some((node) => node.id === id)) return false;
      return commit(updateNodeData(graph, id, patch));
    },
    [commit, currentGraph, isRunning],
  );

  const canUndo = useMemo(() => historyCanUndo(historyRef.current), [historyVersion]);
  const canRedo = useMemo(() => historyCanRedo(historyRef.current), [historyVersion]);

  return {
    nodes,
    edges,
    onNodesChange,
    onEdgesChange,
    onNodeDragStart,
    onNodeDragStop,
    addNode,
    connect,
    deleteSelection: selection.deleteSelection,
    copySelection: selection.copySelection,
    paste: selection.paste,
    selectAll,
    clearSelection,
    undo,
    redo,
    updateData,
    canUndo,
    canRedo,
    load,
  };
}
