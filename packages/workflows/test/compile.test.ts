import { describe, expect, it } from 'vitest';
import { graphV2Schema, type CanvasGraph, type GraphNode } from '@minkai/shared';
import { canonical, compileGraph, CompileError, nodeCacheKey, stableHash } from '../src/compile.js';

const node = (
  id: string,
  type: GraphNode['type'],
  data: Record<string, unknown> = {},
): GraphNode => ({
  id,
  type,
  position: { x: 0, y: 0 },
  data,
});
const edge = (
  id: string,
  source: string,
  sourcePort: string,
  target: string,
  targetPort: string,
) => ({
  id,
  source,
  sourcePort,
  target,
  targetPort,
});
const withData = (graph: CanvasGraph, id: string, data: Record<string, unknown>): CanvasGraph =>
  graphV2Schema.parse({
    ...graph,
    nodes: graph.nodes.map((n) => (n.id === id ? { ...n, data } : n)),
  });

// A diamond: one prompt branches into an image model and a video model, which
// merge again at the output node.
const diamond = () =>
  graphV2Schema.parse({
    version: 2,
    nodes: [
      node('p', 'prompt', { text: 'a cat' }),
      node('m1', 'model', { modelId: 'x' }),
      node('m2', 'model', { modelId: 'y', output: 'video' }),
      node('o', 'output'),
    ],
    edges: [
      edge('e1', 'p', 'text', 'm1', 'prompt'),
      edge('e2', 'p', 'text', 'm2', 'prompt'),
      edge('e3', 'm1', 'result', 'o', 'image'),
      edge('e4', 'm2', 'result', 'o', 'video'),
    ],
  });

describe('compileGraph topological planning', () => {
  it('orders a diamond branch-then-merge and groups independent nodes into waves', () => {
    const plan = compileGraph(diamond());
    expect(plan.waves).toEqual([['p'], ['m1', 'm2'], ['o']]);
    expect(plan.order.indexOf('p')).toBeLessThan(plan.order.indexOf('m1'));
    expect(plan.order.indexOf('m1')).toBeLessThan(plan.order.indexOf('o'));
    expect(plan.order.indexOf('m2')).toBeLessThan(plan.order.indexOf('o'));
  });

  it('records each node inputs', () => {
    const plan = compileGraph(diamond());
    expect(plan.inputs.o).toEqual([
      { port: 'image', source: 'm1', sourcePort: 'result' },
      { port: 'video', source: 'm2', sourcePort: 'result' },
    ]);
  });

  it('returns an empty plan for an empty graph', () => {
    const plan = compileGraph(graphV2Schema.parse({ version: 2, nodes: [], edges: [] }));
    expect(plan.order).toEqual([]);
    expect(plan.waves).toEqual([]);
  });

  it('detects a cycle and names the nodes involved', () => {
    const cyclic = {
      version: 2,
      nodes: [node('a', 'enhance'), node('b', 'enhance')],
      edges: [edge('e1', 'a', 'text', 'b', 'text'), edge('e2', 'b', 'text', 'a', 'text')],
    } as unknown as CanvasGraph;
    expect(() => compileGraph(cyclic)).toThrow(CompileError);
    try {
      compileGraph(cyclic);
    } catch (error) {
      expect((error as CompileError).code).toBe('cycle');
      expect((error as CompileError).message).toContain('a');
      expect((error as CompileError).message).toContain('b');
    }
  });

  it('rejects a type-invalid connection even if it bypassed the schema', () => {
    const bad = {
      version: 2,
      nodes: [node('p', 'prompt'), node('m', 'model')],
      edges: [edge('e1', 'p', 'text', 'm', 'image')],
    } as unknown as CanvasGraph;
    expect(() => compileGraph(bad)).toThrow(CompileError);
    try {
      compileGraph(bad);
    } catch (error) {
      expect((error as CompileError).code).toBe('invalid-connection');
    }
  });
});

describe('cache keys', () => {
  it('are stable across recompiles and node/edge ordering', () => {
    const a = compileGraph(diamond());
    const b = compileGraph(diamond());
    expect(a.keys).toEqual(b.keys);
    const g = diamond();
    const reordered = graphV2Schema.parse({
      version: 2,
      nodes: [...g.nodes].reverse(),
      edges: [...g.edges].reverse(),
    });
    expect(compileGraph(reordered).keys).toEqual(a.keys);
  });

  it('invalidate a node and everything downstream when its config changes', () => {
    const base = compileGraph(diamond());
    const changed = compileGraph(withData(diamond(), 'p', { text: 'a dog' }));
    for (const id of ['p', 'm1', 'm2', 'o']) expect(changed.keys[id]).not.toBe(base.keys[id]);
  });

  it('leave unrelated parallel branches untouched', () => {
    const base = compileGraph(diamond());
    const changed = compileGraph(
      withData(diamond(), 'm1', { modelId: 'x', params: { steps: 30 } }),
    );
    expect(changed.keys.m1).not.toBe(base.keys.m1);
    expect(changed.keys.o).not.toBe(base.keys.o);
    expect(changed.keys.p).toBe(base.keys.p);
    expect(changed.keys.m2).toBe(base.keys.m2);
  });

  it('canonical sorts object keys and stableHash is deterministic', () => {
    expect(canonical({ b: 1, a: 2 })).toBe(canonical({ a: 2, b: 1 }));
    expect(stableHash('abc')).toBe(stableHash('abc'));
    expect(stableHash('abc')).not.toBe(stableHash('abd'));
    expect(nodeCacheKey(node('p', 'prompt', { text: 'x' }), [], {})).toBe(
      nodeCacheKey(node('p', 'prompt', { text: 'x' }), [], {}),
    );
  });
});
