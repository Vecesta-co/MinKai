import { z } from 'zod';

// Canvas graph model (Phase 7). The editor edits it, the compiler (packages/
// workflows) turns it into an execution plan, and the server runs that plan on
// the same job engine Studio uses. Ports are typed so an image output can never
// feed a text input; the compatibility matrix is the single source of truth for
// both the UI (which refuses invalid drags) and the compiler (which rejects them).

export const portTypeSchema = z.enum(['text', 'image', 'video', 'number', 'seed']);
export type PortType = z.infer<typeof portTypeSchema>;

export const nodeTypeSchema = z.enum([
  'prompt',
  'image-input',
  'model',
  'enhance',
  'upscale',
  'video',
  'preview',
  'output',
]);
export type NodeType = z.infer<typeof nodeTypeSchema>;

// target port type -> the source port types it accepts. A number input accepts a
// seed (a seed is a specialised number); a seed input accepts only a seed.
export const PORT_ACCEPTS: Record<PortType, readonly PortType[]> = {
  text: ['text'],
  image: ['image'],
  video: ['video'],
  number: ['number', 'seed'],
  seed: ['seed'],
};

export function canConnectPorts(source: PortType, target: PortType): boolean {
  return PORT_ACCEPTS[target].includes(source);
}

export interface NodePorts {
  inputs: Record<string, PortType>;
  outputs: Record<string, PortType>;
}

export const NODE_PORTS: Record<NodeType, NodePorts> = {
  prompt: { inputs: {}, outputs: { text: 'text' } },
  'image-input': { inputs: {}, outputs: { image: 'image' } },
  model: { inputs: { prompt: 'text', image: 'image', seed: 'seed' }, outputs: { result: 'image' } },
  enhance: { inputs: { text: 'text' }, outputs: { text: 'text' } },
  upscale: { inputs: { image: 'image' }, outputs: { image: 'image' } },
  video: { inputs: { image: 'image', prompt: 'text' }, outputs: { video: 'video' } },
  preview: { inputs: { image: 'image', video: 'video' }, outputs: {} },
  output: { inputs: { image: 'image', video: 'video' }, outputs: {} },
};

export const positionSchema = z.object({ x: z.number(), y: z.number() });
export type Position = z.infer<typeof positionSchema>;

// Node config is free-form here (modelId, prompt text, params...); the compiler
// validates the fields each node type actually consumes.
export const graphNodeSchema = z.object({
  id: z.string().min(1),
  type: nodeTypeSchema,
  position: positionSchema,
  data: z.record(z.string(), z.unknown()).default({}),
});
export type GraphNode = z.infer<typeof graphNodeSchema>;

export const graphEdgeSchema = z.object({
  id: z.string().min(1),
  source: z.string().min(1),
  sourcePort: z.string().min(1),
  target: z.string().min(1),
  targetPort: z.string().min(1),
});
export type GraphEdge = z.infer<typeof graphEdgeSchema>;

// A model node's result port follows the catalog model's capability; the UI sets
// data.output from the catalog so shared never has to import the catalog.
export function portsForNode(node: GraphNode): NodePorts {
  const base = NODE_PORTS[node.type];
  if (node.type !== 'model') return base;
  return {
    inputs: base.inputs,
    outputs: { result: node.data.output === 'video' ? 'video' : 'image' },
  };
}

export interface ConnectionCheck {
  ok: boolean;
  reason?: string;
}

export function checkConnection(
  nodes: readonly GraphNode[],
  edge: Omit<GraphEdge, 'id'>,
): ConnectionCheck {
  if (edge.source === edge.target) return { ok: false, reason: 'A node cannot connect to itself.' };
  const source = nodes.find((node) => node.id === edge.source);
  const target = nodes.find((node) => node.id === edge.target);
  if (!source || !target)
    return { ok: false, reason: 'Connection references a node that does not exist.' };
  const out = portsForNode(source).outputs[edge.sourcePort];
  const input = portsForNode(target).inputs[edge.targetPort];
  if (!out)
    return { ok: false, reason: `Node ${source.id} has no output port "${edge.sourcePort}".` };
  if (!input)
    return { ok: false, reason: `Node ${target.id} has no input port "${edge.targetPort}".` };
  if (!canConnectPorts(out, input)) {
    return { ok: false, reason: `Cannot connect ${out} to ${input}: incompatible port types.` };
  }
  return { ok: true };
}

export const CURRENT_GRAPH_VERSION = 2;

export const graphV2Schema = z
  .object({
    version: z.literal(2),
    nodes: z.array(graphNodeSchema),
    edges: z.array(graphEdgeSchema),
  })
  .superRefine((graph, ctx) => {
    const ids = new Set<string>();
    for (const node of graph.nodes) {
      if (ids.has(node.id))
        ctx.addIssue({ code: 'custom', message: `Duplicate node id ${node.id}` });
      ids.add(node.id);
    }
    const edgeIds = new Set<string>();
    for (const edge of graph.edges) {
      if (edgeIds.has(edge.id))
        ctx.addIssue({ code: 'custom', message: `Duplicate edge id ${edge.id}` });
      edgeIds.add(edge.id);
      const check = checkConnection(graph.nodes, edge);
      if (!check.ok)
        ctx.addIssue({
          code: 'custom',
          message: check.reason ?? 'Invalid connection',
          path: ['edges'],
        });
    }
  });
export type CanvasGraph = z.infer<typeof graphV2Schema>;

// Legacy v1: flat x/y on nodes and from/to naming on edges. Kept only so old
// exports can be migrated; nothing writes v1 anymore.
const graphV1Schema = z.object({
  version: z.literal(1),
  nodes: z.array(
    z.object({
      id: z.string().min(1),
      type: nodeTypeSchema,
      x: z.number(),
      y: z.number(),
      data: z.record(z.string(), z.unknown()).default({}),
    }),
  ),
  edges: z.array(
    z.object({
      id: z.string().min(1),
      from: z.string().min(1),
      fromPort: z.string().min(1),
      to: z.string().min(1),
      toPort: z.string().min(1),
    }),
  ),
});

export class GraphVersionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'GraphVersionError';
  }
}

// Migration hook: accept any known version and return the current shape. New
// versions add a branch here; unknown versions are a hard error, never a guess.
export function migrateGraph(raw: unknown): CanvasGraph {
  const version = (raw as { version?: unknown } | null)?.version;
  if (version === 1) {
    const v1 = graphV1Schema.parse(raw);
    return graphV2Schema.parse({
      version: 2,
      nodes: v1.nodes.map((node) => ({
        id: node.id,
        type: node.type,
        position: { x: node.x, y: node.y },
        data: node.data,
      })),
      edges: v1.edges.map((edge) => ({
        id: edge.id,
        source: edge.from,
        sourcePort: edge.fromPort,
        target: edge.to,
        targetPort: edge.toPort,
      })),
    });
  }
  if (version === 2) return graphV2Schema.parse(raw);
  throw new GraphVersionError(
    `Unsupported graph version: ${String(version)}. Expected 1 or ${CURRENT_GRAPH_VERSION}.`,
  );
}
