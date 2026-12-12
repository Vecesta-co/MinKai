import { describe, expect, it } from 'vitest';
import {
  canConnectPorts,
  checkConnection,
  CURRENT_GRAPH_VERSION,
  graphV2Schema,
  GraphVersionError,
  migrateGraph,
  NODE_PORTS,
  PORT_ACCEPTS,
  portsForNode,
  type GraphNode,
  type PortType,
} from '../src/graph.js';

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

const PORTS: PortType[] = ['text', 'image', 'video', 'number', 'seed'];

describe('port type-compatibility matrix', () => {
  it('matches PORT_ACCEPTS for every source/target pair', () => {
    for (const source of PORTS) {
      for (const target of PORTS) {
        expect(canConnectPorts(source, target)).toBe(PORT_ACCEPTS[target].includes(source));
      }
    }
  });

  it('allows same-type and seed-into-number, rejects cross-media', () => {
    expect(canConnectPorts('text', 'text')).toBe(true);
    expect(canConnectPorts('image', 'image')).toBe(true);
    expect(canConnectPorts('video', 'video')).toBe(true);
    expect(canConnectPorts('number', 'number')).toBe(true);
    expect(canConnectPorts('seed', 'seed')).toBe(true);
    expect(canConnectPorts('seed', 'number')).toBe(true);
    expect(canConnectPorts('number', 'seed')).toBe(false);
    expect(canConnectPorts('text', 'image')).toBe(false);
    expect(canConnectPorts('image', 'text')).toBe(false);
    expect(canConnectPorts('image', 'video')).toBe(false);
    expect(canConnectPorts('video', 'image')).toBe(false);
  });
});

describe('node ports', () => {
  it('exposes the declared ports for every node type', () => {
    expect(NODE_PORTS.prompt.outputs.text).toBe('text');
    expect(NODE_PORTS['image-input'].outputs.image).toBe('image');
    expect(NODE_PORTS.enhance.inputs.text).toBe('text');
    expect(NODE_PORTS.upscale.inputs.image).toBe('image');
    expect(NODE_PORTS.video.outputs.video).toBe('video');
    expect(NODE_PORTS.output.outputs).toEqual({});
  });

  it('model result port follows data.output', () => {
    expect(portsForNode(node('m', 'model')).outputs.result).toBe('image');
    expect(portsForNode(node('m', 'model', { output: 'video' })).outputs.result).toBe('video');
    expect(portsForNode(node('m', 'model', { output: 'image' })).outputs.result).toBe('image');
  });
});

describe('checkConnection', () => {
  const nodes = [node('p', 'prompt'), node('m', 'model'), node('o', 'output')];

  it('accepts a type-correct connection', () => {
    expect(checkConnection(nodes, edge('e', 'p', 'text', 'm', 'prompt')).ok).toBe(true);
    expect(checkConnection(nodes, edge('e', 'm', 'result', 'o', 'image')).ok).toBe(true);
  });

  it('rejects incompatible types, unknown ports, self-loops and missing nodes', () => {
    expect(checkConnection(nodes, edge('e', 'p', 'text', 'm', 'image')).ok).toBe(false);
    expect(checkConnection(nodes, edge('e', 'p', 'nope', 'm', 'prompt')).ok).toBe(false);
    expect(checkConnection(nodes, edge('e', 'm', 'result', 'm', 'prompt')).ok).toBe(false);
    expect(checkConnection(nodes, edge('e', 'ghost', 'text', 'm', 'prompt')).ok).toBe(false);
  });
});

describe('graphV2Schema', () => {
  const valid = {
    version: 2,
    nodes: [node('p', 'prompt'), node('m', 'model'), node('o', 'output')],
    edges: [edge('e1', 'p', 'text', 'm', 'prompt'), edge('e2', 'm', 'result', 'o', 'image')],
  };

  it('parses a well-formed graph', () => {
    expect(graphV2Schema.parse(valid).nodes).toHaveLength(3);
  });

  it('rejects duplicate node ids and duplicate edge ids', () => {
    expect(
      graphV2Schema.safeParse({ ...valid, nodes: [node('p', 'prompt'), node('p', 'model')] })
        .success,
    ).toBe(false);
    expect(
      graphV2Schema.safeParse({
        ...valid,
        edges: [edge('e1', 'p', 'text', 'm', 'prompt'), edge('e1', 'p', 'text', 'm', 'prompt')],
      }).success,
    ).toBe(false);
  });

  it('rejects edges with incompatible types or dangling endpoints', () => {
    expect(
      graphV2Schema.safeParse({ ...valid, edges: [edge('e1', 'p', 'text', 'm', 'image')] }).success,
    ).toBe(false);
    expect(
      graphV2Schema.safeParse({ ...valid, edges: [edge('e1', 'p', 'text', 'ghost', 'prompt')] })
        .success,
    ).toBe(false);
  });
});

describe('migrateGraph', () => {
  it('upgrades v1 flat coordinates and from/to edges to v2', () => {
    const v1 = {
      version: 1,
      nodes: [
        { id: 'p', type: 'prompt', x: 10, y: 20, data: { text: 'hi' } },
        { id: 'o', type: 'output', x: 300, y: 20, data: {} },
      ],
      edges: [{ id: 'e1', from: 'p', fromPort: 'text', to: 'o', toPort: 'image' }],
    };
    // prompt.text -> output.image is type-invalid; use a model in between instead.
    v1.nodes.splice(1, 0, { id: 'm', type: 'model', x: 150, y: 20, data: {} });
    v1.edges = [
      { id: 'e1', from: 'p', fromPort: 'text', to: 'm', toPort: 'prompt' },
      { id: 'e2', from: 'm', fromPort: 'result', to: 'o', toPort: 'image' },
    ];
    const migrated = migrateGraph(v1);
    expect(migrated.version).toBe(CURRENT_GRAPH_VERSION);
    expect(migrated.nodes[0]?.position).toEqual({ x: 10, y: 20 });
    expect(migrated.edges[0]).toMatchObject({
      source: 'p',
      sourcePort: 'text',
      target: 'm',
      targetPort: 'prompt',
    });
  });

  it('passes v2 through unchanged', () => {
    const v2 = { version: 2, nodes: [node('p', 'prompt')], edges: [] };
    expect(migrateGraph(v2)).toEqual(graphV2Schema.parse(v2));
  });

  it('throws GraphVersionError on unknown versions and ZodError on malformed input', () => {
    expect(() => migrateGraph({ version: 99, nodes: [], edges: [] })).toThrow(GraphVersionError);
    expect(() => migrateGraph({ version: 2, nodes: 'nope' })).toThrow();
    expect(() => migrateGraph(null)).toThrow(GraphVersionError);
  });
});
