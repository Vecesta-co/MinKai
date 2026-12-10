import { describe, expect, it } from 'vitest';
import type { CanvasGraph } from '@minkai/shared';
import {
  addNode,
  connect,
  disconnect,
  emptyGraph,
  flowToGraph,
  graphToFlow,
  moveNode,
  removeNodes,
  updateNodeData,
  withDragPositions,
} from '../src/components/canvas/graph-state';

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

describe('graph-state', () => {
  it('starts empty and adds a node with a generated, non-colliding id', () => {
    const first = addNode(emptyGraph(), 'prompt');
    expect(first.nodes).toHaveLength(1);
    const firstId = first.nodes[0]?.id;
    expect(firstId).toBe('canvas-prompt');

    const second = addNode(first, 'prompt');
    expect(second.nodes.map((node) => node.id)).toEqual(['canvas-prompt', 'canvas-prompt-2']);

    const explicit = addNode(chain(), 'prompt', { x: 10, y: 10 });
    expect(explicit.nodes.at(-1)?.id).toBe('canvas-prompt');
    const collided = addNode(explicit, 'prompt');
    expect(collided.nodes.at(-1)?.id).toBe('canvas-prompt-2');
  });

  it('removes a node together with every edge that touches it', () => {
    const next = removeNodes(chain(), ['model']);
    expect(next.nodes.map((node) => node.id)).toEqual(['prompt', 'output']);
    expect(next.edges).toEqual([]);
  });

  it('moves a node and merges its data without mutating the input graph', () => {
    const original = chain();
    const moved = moveNode(original, 'prompt', { x: 40, y: 60 });
    expect(moved.nodes[0]?.position).toEqual({ x: 40, y: 60 });
    expect(original.nodes[0]?.position).toEqual({ x: 0, y: 0 });

    const updated = updateNodeData(moved, 'prompt', { text: 'new text', seed: 7 });
    expect(updated.nodes[0]?.data).toEqual({ text: 'new text', seed: 7 });
    expect(moved.nodes[0]?.data).toEqual({ text: 'harbor' });
  });

  it('connects compatible ports and refuses incompatible or self connections', () => {
    const base = removeNodes(chain(), ['model', 'output']);
    const withModel = addNode(base, 'model');
    const modelId = withModel.nodes.at(-1)?.id;
    expect(modelId).toBeDefined();
    if (!modelId) throw new Error('model node missing');

    const valid = connect(withModel, {
      source: 'prompt',
      sourcePort: 'text',
      target: modelId,
      targetPort: 'prompt',
    });
    expect(valid.ok).toBe(true);
    if (valid.ok) expect(valid.graph.edges).toHaveLength(1);

    const invalid = connect(withModel, {
      source: 'prompt',
      sourcePort: 'text',
      target: modelId,
      targetPort: 'image',
    });
    expect(invalid).toEqual({ ok: false, reason: expect.stringContaining('incompatible') });

    const self = connect(withModel, {
      source: 'prompt',
      sourcePort: 'text',
      target: 'prompt',
      targetPort: 'text',
    });
    expect(self.ok).toBe(false);
  });

  it('suffixes a colliding edge id and disconnects by id', () => {
    const base = removeNodes(chain(), ['model', 'output']);
    const withModel = addNode(base, 'model');
    const modelId = withModel.nodes.at(-1)?.id;
    if (!modelId) throw new Error('model node missing');
    const connection = {
      source: 'prompt',
      sourcePort: 'text',
      target: modelId,
      targetPort: 'prompt',
    };

    const first = connect(withModel, connection);
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    const second = connect(first.graph, connection);
    expect(second.ok).toBe(true);
    if (!second.ok) return;
    expect(second.edge.id).toBe(`${first.edge.id}-2`);
    expect(disconnect(second.graph, first.edge.id).edges.map((edge) => edge.id)).toEqual([
      second.edge.id,
    ]);
  });

  it('round-trips between the persisted graph and React Flow elements', () => {
    const graph = chain();
    const flow = graphToFlow(graph);
    expect(flow.edges[0]).toMatchObject({ sourceHandle: 'text', targetHandle: 'prompt' });
    expect(flowToGraph(flow.nodes, flow.edges)).toEqual(graph);
  });

  it('overlays drag-stop positions without dropping untouched nodes', () => {
    const flow = graphToFlow(chain());
    const modelBefore = flow.nodes.find((node) => node.id === 'model')?.position;

    const merged = withDragPositions(flow.nodes, [
      { id: 'prompt', position: { x: 120, y: 80 } },
    ]);

    expect(merged).toHaveLength(flow.nodes.length);
    expect(merged.find((node) => node.id === 'prompt')?.position).toEqual({ x: 120, y: 80 });
    expect(merged.find((node) => node.id === 'model')?.position).toEqual(modelBefore);
  });
});
