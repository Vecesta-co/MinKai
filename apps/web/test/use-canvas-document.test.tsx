// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { EdgeChangeset, NodeChangeset } from '@xyflow/react';
import type { CanvasGraph } from '@minkai/shared';
import {
  emptyGraph,
  graphToFlow,
  type CanvasFlowEdge,
  type CanvasFlowNode,
} from '../src/components/canvas/graph-state';
import { useCanvasDocument } from '../src/components/canvas/use-canvas-document';

function chain(): CanvasGraph {
  return {
    version: 2,
    nodes: [
      { id: 'prompt', type: 'prompt', position: { x: 0, y: 0 }, data: { text: 'harbor' } },
      { id: 'model', type: 'model', position: { x: 260, y: 0 }, data: { modelId: 'sd-1.5' } },
      { id: 'output', type: 'output', position: { x: 520, y: 0 }, data: {} },
    ],
    edges: [
      { id: 'e1', source: 'prompt', sourcePort: 'text', target: 'model', targetPort: 'prompt' },
      { id: 'e2', source: 'model', sourcePort: 'result', target: 'output', targetPort: 'image' },
    ],
  };
}

function setup(isRunning = false) {
  const graphRef = { current: emptyGraph() };
  const onCommit = vi.fn();
  const hook = renderHook(() => useCanvasDocument({ isRunning, graphRef, onCommit }));
  return { ...hook, graphRef, onCommit };
}

function selectNode(id: string, selected = true): NodeChangeset<CanvasFlowNode> {
  return new NodeChangeset<CanvasFlowNode>([{ type: 'select', id, selected }]);
}

function selectEdge(id: string, selected = true): EdgeChangeset<CanvasFlowEdge> {
  return new EdgeChangeset<CanvasFlowEdge>([{ type: 'select', id, selected }]);
}

describe('useCanvasDocument', () => {
  it('loads a graph, adds a node in one history entry, and undo/redo restores it', () => {
    const { result, graphRef, onCommit } = setup();
    act(() => result.current.load(chain()));
    expect(result.current.nodes).toHaveLength(3);
    expect(result.current.canUndo).toBe(false);
    expect(graphRef.current.nodes).toHaveLength(3);

    act(() => result.current.addNode('prompt'));
    expect(result.current.nodes).toHaveLength(4);
    expect(result.current.canUndo).toBe(true);
    expect(result.current.canRedo).toBe(false);
    expect(onCommit).toHaveBeenCalledTimes(1);

    act(() => result.current.undo());
    expect(result.current.nodes).toHaveLength(3);
    expect(result.current.canUndo).toBe(false);
    expect(result.current.canRedo).toBe(true);

    act(() => result.current.redo());
    expect(result.current.nodes).toHaveLength(4);
  });

  it('does not record drag frames but records the drag stop as one entry', () => {
    const { result, onCommit } = setup();
    act(() => result.current.load(chain()));

    const frames = new NodeChangeset<CanvasFlowNode>([
      { type: 'position', id: 'prompt', position: { x: 10, y: 10 }, dragging: true },
    ]);
    act(() => result.current.onNodesChange(frames));
    expect(result.current.canUndo).toBe(false);
    expect(onCommit).not.toHaveBeenCalled();

    const moved = result.current.nodes.map((node) =>
      node.id === 'prompt' ? { ...node, position: { x: 160, y: 96 } } : node,
    );
    const target = moved.find((node) => node.id === 'prompt');
    if (!target) throw new Error('prompt node missing');
    act(() =>
      result.current.onNodeDragStart(new MouseEvent('dragstart'), target, result.current.nodes),
    );
    // React Flow's drag-stop payload lists only the nodes that moved, not the
    // whole graph; the hook must still commit a complete, valid document.
    act(() => result.current.onNodeDragStop(new MouseEvent('dragstop'), target, [target]));

    expect(result.current.canUndo).toBe(true);
    expect(onCommit).toHaveBeenCalledTimes(1);
    expect(result.current.nodes).toHaveLength(3);
    expect(result.current.edges).toHaveLength(2);
    expect(result.current.nodes.find((node) => node.id === 'prompt')?.position).toEqual({
      x: 160,
      y: 96,
    });

    act(() => result.current.undo());
    expect(result.current.nodes.find((node) => node.id === 'prompt')?.position).toEqual({
      x: 0,
      y: 0,
    });
  });

  it('deletes mixed node and edge selection as a single history entry', () => {
    const { result, onCommit } = setup();
    act(() => result.current.load(chain()));
    act(() => result.current.onNodesChange(selectNode('model')));
    act(() => result.current.onEdgesChange(selectEdge('e1')));

    let removed = false;
    act(() => {
      removed = result.current.deleteSelection();
    });
    expect(removed).toBe(true);
    expect(result.current.nodes.map((node) => node.id)).toEqual(['prompt', 'output']);
    expect(result.current.edges).toEqual([]);
    expect(onCommit).toHaveBeenCalledTimes(1);

    act(() => result.current.undo());
    expect(result.current.nodes).toHaveLength(3);
    expect(result.current.edges).toHaveLength(2);
  });

  it('copies and pastes a selected subgraph as one history entry', () => {
    const { result, onCommit } = setup();
    act(() => result.current.load(chain()));
    act(() => result.current.onNodesChange(selectNode('prompt')));

    let copied = false;
    act(() => {
      copied = result.current.copySelection();
    });
    expect(copied).toBe(true);
    expect(onCommit).not.toHaveBeenCalled();

    let pasted = false;
    act(() => {
      pasted = result.current.paste();
    });
    expect(pasted).toBe(true);
    expect(result.current.nodes).toHaveLength(4);
    expect(result.current.nodes.some((node) => node.id === 'n-1')).toBe(true);
    expect(result.current.edges).toHaveLength(2);
    expect(onCommit).toHaveBeenCalledTimes(1);

    act(() => result.current.undo());
    expect(result.current.nodes).toHaveLength(3);
  });

  it('records data updates and restores them with undo', () => {
    const { result } = setup();
    act(() => result.current.load(chain()));

    let updated = false;
    act(() => {
      updated = result.current.updateData('prompt', { text: 'new text' });
    });
    expect(updated).toBe(true);
    expect(result.current.nodes.find((node) => node.id === 'prompt')?.data.text).toBe('new text');

    act(() => result.current.undo());
    expect(result.current.nodes.find((node) => node.id === 'prompt')?.data.text).toBe('harbor');
  });

  it('selects and clears every node and edge without creating history', () => {
    const { result, onCommit } = setup();
    act(() => result.current.load(chain()));

    act(() => result.current.selectAll());
    expect(result.current.nodes.every((node) => node.selected === true)).toBe(true);
    expect(result.current.edges.every((edge) => edge.selected === true)).toBe(true);
    expect(result.current.canUndo).toBe(false);

    act(() => result.current.clearSelection());
    expect(result.current.nodes.every((node) => node.selected !== true)).toBe(true);
    expect(result.current.edges.every((edge) => edge.selected !== true)).toBe(true);
    expect(onCommit).not.toHaveBeenCalled();
  });

  it('makes mutating actions no-ops while a run is active', () => {
    const { result, onCommit } = setup(true);
    act(() => result.current.load(chain()));
    act(() => result.current.onNodesChange(selectNode('prompt')));

    act(() => {
      result.current.copySelection();
    });

    act(() => result.current.addNode('prompt'));
    act(() => {
      expect(result.current.paste()).toBe(false);
      expect(result.current.deleteSelection()).toBe(false);
      expect(result.current.undo()).toBe(false);
      expect(result.current.redo()).toBe(false);
      expect(result.current.updateData('prompt', { text: 'blocked' })).toBe(false);
    });
    expect(result.current.nodes).toHaveLength(3);
    expect(onCommit).not.toHaveBeenCalled();
  });

  it('fills the graph ref from the persisted flow adapter', () => {
    const { result, graphRef } = setup();
    const graph = chain();
    act(() => result.current.load(graph));
    expect(graphRef.current).toEqual(graph);
    expect(graphToFlow(graphRef.current).nodes).toHaveLength(3);
  });
});
