import {
  checkConnection,
  graphV2Schema,
  type CanvasGraph,
  type GraphEdge,
  type GraphNode,
  type NodeType,
  type Position,
} from '@minkai/shared';
import type { Edge, Node } from '@xyflow/react';

// React Flow works on its own Node/Edge arrays; the persisted document is the
// shared CanvasGraph. These aliases keep the adapter honest without inventing a
// second graph model.
export type CanvasFlowNode = Node<Record<string, unknown>, NodeType>;
export type CanvasFlowEdge = Edge;

export function emptyGraph(): CanvasGraph {
  return { version: 2, nodes: [], edges: [] };
}

function uniqueId(base: string, used: ReadonlySet<string>): string {
  if (!used.has(base)) return base;
  let counter = 2;
  while (used.has(`${base}-${counter}`)) counter += 1;
  return `${base}-${counter}`;
}

export function nodeIdFor(graph: CanvasGraph, type: NodeType): string {
  return uniqueId(`canvas-${type}`, new Set(graph.nodes.map((node) => node.id)));
}

function edgeIdFor(graph: CanvasGraph, source: string, target: string): string {
  return uniqueId(`${source}->${target}`, new Set(graph.edges.map((edge) => edge.id)));
}

function defaultPosition(graph: CanvasGraph): Position {
  const index = graph.nodes.length;
  return { x: 80 + (index % 4) * 240, y: 80 + Math.floor(index / 4) * 160 };
}

export function addNode(
  graph: CanvasGraph,
  type: NodeType,
  position: Position = defaultPosition(graph),
  data: Record<string, unknown> = {},
): CanvasGraph {
  const node: GraphNode = { id: nodeIdFor(graph, type), type, position, data };
  return { ...graph, nodes: [...graph.nodes, node] };
}

export function removeNodes(graph: CanvasGraph, ids: readonly string[]): CanvasGraph {
  const removed = new Set(ids);
  return {
    ...graph,
    nodes: graph.nodes.filter((node) => !removed.has(node.id)),
    edges: graph.edges.filter((edge) => !removed.has(edge.source) && !removed.has(edge.target)),
  };
}

export function moveNode(graph: CanvasGraph, id: string, position: Position): CanvasGraph {
  return {
    ...graph,
    nodes: graph.nodes.map((node) => (node.id === id ? { ...node, position } : node)),
  };
}

export function updateNodeData(
  graph: CanvasGraph,
  id: string,
  patch: Record<string, unknown>,
): CanvasGraph {
  return {
    ...graph,
    nodes: graph.nodes.map((node) =>
      node.id === id ? { ...node, data: { ...node.data, ...patch } } : node,
    ),
  };
}

export interface ConnectionInput {
  source: string;
  sourcePort: string;
  target: string;
  targetPort: string;
}

export type ConnectResult =
  | { ok: true; graph: CanvasGraph; edge: GraphEdge }
  | { ok: false; reason: string };

export function connect(graph: CanvasGraph, connection: ConnectionInput): ConnectResult {
  const check = checkConnection(graph.nodes, connection);
  if (!check.ok) return { ok: false, reason: check.reason ?? 'Invalid connection.' };
  const edge: GraphEdge = {
    id: edgeIdFor(graph, connection.source, connection.target),
    ...connection,
  };
  return { ok: true, graph: { ...graph, edges: [...graph.edges, edge] }, edge };
}

export function disconnect(graph: CanvasGraph, edgeId: string): CanvasGraph {
  return { ...graph, edges: graph.edges.filter((edge) => edge.id !== edgeId) };
}

// React Flow's drag-stop payload lists only the nodes that moved. Overlay their
// final positions on the live array so a multi-node drag persists a complete
// graph instead of a partial one whose edges point at missing nodes.
export function withDragPositions(
  nodes: readonly CanvasFlowNode[],
  moved: readonly Pick<CanvasFlowNode, 'id' | 'position'>[],
): CanvasFlowNode[] {
  const finalPositions = new Map(
    moved.map((node) => [node.id, node.position] as const),
  );
  return nodes.map((node) => {
    const position = finalPositions.get(node.id);
    return position === undefined ? node : { ...node, position };
  });
}

export function graphToFlow(graph: CanvasGraph): {
  nodes: CanvasFlowNode[];
  edges: CanvasFlowEdge[];
} {
  return {
    nodes: graph.nodes.map((node) => ({
      id: node.id,
      type: node.type,
      position: { ...node.position },
      data: { ...node.data },
    })),
    edges: graph.edges.map((edge) => ({
      id: edge.id,
      source: edge.source,
      target: edge.target,
      sourceHandle: edge.sourcePort,
      targetHandle: edge.targetPort,
    })),
  };
}

export function flowToGraph(
  nodes: readonly CanvasFlowNode[],
  edges: readonly CanvasFlowEdge[],
): CanvasGraph {
  return graphV2Schema.parse({
    version: 2,
    nodes: nodes.map((node) => ({
      id: node.id,
      type: node.type,
      position: { ...node.position },
      data: node.data,
    })),
    edges: edges.map((edge) => {
      if (!edge.sourceHandle || !edge.targetHandle) {
        throw new Error(`Edge ${edge.id} is missing a port handle.`);
      }
      return {
        id: edge.id,
        source: edge.source,
        sourcePort: edge.sourceHandle,
        target: edge.target,
        targetPort: edge.targetHandle,
      };
    }),
  });
}
