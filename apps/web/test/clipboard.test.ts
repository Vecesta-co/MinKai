import { describe, expect, it } from 'vitest';
import type { CanvasGraph, GraphEdge, GraphNode, NodeType } from '@minkai/shared';
import {
  CLIPBOARD_OFFSET,
  copySelection,
  pasteClipboard,
} from '../src/components/canvas/clipboard';

function node(
  id: string,
  type: NodeType,
  x: number,
  y: number,
  data: Record<string, unknown> = {},
): GraphNode {
  return { id, type, position: { x, y }, data };
}

function edge(
  id: string,
  source: string,
  sourcePort: string,
  target: string,
  targetPort: string,
): GraphEdge {
  return { id, source, sourcePort, target, targetPort };
}

function fixture(): CanvasGraph {
  return {
    version: 2,
    nodes: [
      node('p', 'prompt', 0, 0, { text: 'harbor' }),
      node('e1', 'enhance', 200, 0),
      node('e2', 'enhance', 200, 120),
      node('m', 'model', 400, 60, { modelId: 'sd-1.5' }),
      node('o', 'output', 600, 60),
      node('x', 'prompt', 0, 200, { text: 'external' }),
    ],
    edges: [
      edge('p-e1', 'p', 'text', 'e1', 'text'),
      edge('p-e2', 'p', 'text', 'e2', 'text'),
      edge('e1-m', 'e1', 'text', 'm', 'prompt'),
      edge('e2-m', 'e2', 'text', 'm', 'prompt'),
      edge('m-o', 'm', 'result', 'o', 'image'),
      edge('p-x', 'p', 'text', 'x', 'text'),
    ],
  };
}

describe('clipboard', () => {
  it('copies selected nodes and only edges whose endpoints are both selected', () => {
    const clipboard = copySelection(fixture(), ['p', 'e1', 'e2', 'm']);
    expect(clipboard.nodes.map((entry) => entry.id)).toEqual(['p', 'e1', 'e2', 'm']);
    expect(clipboard.edges.map((entry) => entry.id)).toEqual(['p-e1', 'p-e2', 'e1-m', 'e2-m']);
  });

  it('detaches the clipboard from the source document', () => {
    const graph = fixture();
    const clipboard = copySelection(graph, ['p']);
    const source = graph.nodes.find((entry) => entry.id === 'p');
    const copied = clipboard.nodes[0];
    if (!source || !copied) throw new Error('fixture node missing');
    copied.position.x = 999;
    copied.data.text = 'changed';
    expect(source.position.x).toBe(0);
    expect(source.data.text).toBe('harbor');
  });

  it('pastes with an offset and deterministically remaps node ids', () => {
    const graph = fixture();
    const clipboard = copySelection(graph, ['p', 'e1']);
    const first = pasteClipboard(graph, clipboard);
    const second = pasteClipboard(graph, clipboard);
    if (!first || !second) throw new Error('paste returned null');

    expect(first.pastedNodeIds).toEqual(['n-1', 'n-2']);
    expect(second.pastedNodeIds).toEqual(['n-1', 'n-2']);

    const pasted = first.graph.nodes.filter((entry) => first.pastedNodeIds.includes(entry.id));
    expect(pasted.map((entry) => entry.position)).toEqual([
      { x: CLIPBOARD_OFFSET.x, y: CLIPBOARD_OFFSET.y },
      { x: 200 + CLIPBOARD_OFFSET.x, y: CLIPBOARD_OFFSET.y },
    ]);
  });

  it('rewires internal edges to the remapped nodes and never external ones', () => {
    const graph = fixture();
    const clipboard = copySelection(graph, ['p', 'e1', 'e2', 'm']);
    const result = pasteClipboard(graph, clipboard);
    if (!result) throw new Error('paste returned null');

    const pastedIds = new Set(result.pastedNodeIds);
    const pastedEdges = result.graph.edges.filter(
      (entry) => !graph.edges.some((original) => original.id === entry.id),
    );
    expect(pastedEdges).toHaveLength(4);
    expect(pastedEdges.map((entry) => entry.id)).toEqual(['e-1', 'e-2', 'e-3', 'e-4']);
    for (const entry of pastedEdges) {
      expect(pastedIds.has(entry.source)).toBe(true);
      expect(pastedIds.has(entry.target)).toBe(true);
      expect(entry.source.startsWith('n-')).toBe(true);
      expect(entry.target.startsWith('n-')).toBe(true);
    }
  });

  it('preserves a self-loop and points it at the remapped node', () => {
    const graph: CanvasGraph = {
      version: 2,
      nodes: [node('a', 'enhance', 0, 0)],
      edges: [edge('loop', 'a', 'text', 'a', 'text')],
    };
    const clipboard = copySelection(graph, ['a']);
    expect(clipboard.edges.map((entry) => entry.id)).toEqual(['loop']);

    const result = pasteClipboard(graph, clipboard);
    if (!result) throw new Error('paste returned null');
    const [pasted] = result.graph.nodes.filter((entry) => result.pastedNodeIds.includes(entry.id));
    if (!pasted) throw new Error('pasted node missing');
    const loop = result.graph.edges.find((entry) => entry.id === 'e-1');
    expect(loop).toMatchObject({ source: pasted.id, target: pasted.id });
  });

  it('preserves parallel edges with distinct remapped ids', () => {
    const graph: CanvasGraph = {
      version: 2,
      nodes: [node('a', 'enhance', 0, 0), node('b', 'enhance', 200, 0)],
      edges: [edge('first', 'a', 'text', 'b', 'text'), edge('second', 'a', 'text', 'b', 'text')],
    };
    const clipboard = copySelection(graph, ['a', 'b']);
    expect(clipboard.edges).toHaveLength(2);

    const result = pasteClipboard(graph, clipboard);
    if (!result) throw new Error('paste returned null');
    const pastedEdges = result.graph.edges.filter(
      (entry) => !graph.edges.some((original) => original.id === entry.id),
    );
    expect(pastedEdges.map((entry) => entry.id)).toEqual(['e-1', 'e-2']);
    expect(new Set(pastedEdges.map((entry) => entry.source)).size).toBe(1);
    expect(new Set(pastedEdges.map((entry) => entry.target)).size).toBe(1);
  });

  it('avoids colliding with existing node and edge ids', () => {
    const graph = fixture();
    graph.nodes.push(node('n-1', 'prompt', 0, 0));
    graph.edges.push(edge('e-1', 'p', 'text', 'n-1', 'text'));
    const clipboard = copySelection(graph, ['p', 'e1']);

    const result = pasteClipboard(graph, clipboard);
    if (!result) throw new Error('paste returned null');
    expect(result.pastedNodeIds).toEqual(['n-2', 'n-3']);
    const pastedEdges = result.graph.edges.filter(
      (entry) => !graph.edges.some((original) => original.id === entry.id),
    );
    expect(pastedEdges.map((entry) => entry.id)).toEqual(['e-2']);
  });

  it('accepts injected id factories and still guarantees uniqueness', () => {
    const graph = fixture();
    const clipboard = copySelection(graph, ['p', 'e1']);
    const result = pasteClipboard(graph, clipboard, {
      createNodeId: () => 'p',
      createEdgeId: () => 'e',
    });
    if (!result) throw new Error('paste returned null');
    expect(result.pastedNodeIds).toEqual(['p-2', 'p-3']);
    expect(result.graph.edges.filter((entry) => entry.source === 'p-2')).toHaveLength(1);
  });

  it('returns null for an empty clipboard', () => {
    expect(pasteClipboard(fixture(), { nodes: [], edges: [] })).toBeNull();
  });
});
