import type { CanvasGraph, GraphEdge, GraphNode, Position } from '@minkai/shared';

// A clipboard is a detached subgraph: nodes plus only the edges whose two
// endpoints are both copied. Keeping the persisted GraphNode/GraphEdge shapes
// means paste can reuse the same validates-ports document the server stores.

export interface Clipboard {
  nodes: GraphNode[];
  edges: GraphEdge[];
}

export interface PasteResult {
  graph: CanvasGraph;
  pastedNodeIds: string[];
}

export interface PasteOptions {
  offset?: Position;
  /** Injectable for deterministic tests; defaults to collision-safe n-/e- ids. */
  createNodeId?: (index: number) => string;
  createEdgeId?: (index: number) => string;
}

export const CLIPBOARD_OFFSET: Position = { x: 32, y: 32 };

function cloneNode(node: GraphNode): GraphNode {
  return {
    id: node.id,
    type: node.type,
    position: { ...node.position },
    data: { ...node.data },
  };
}

function cloneEdge(edge: GraphEdge): GraphEdge {
  return { ...edge };
}

export function copySelection(
  graph: CanvasGraph,
  selectedNodeIds: readonly string[],
): Clipboard {
  const selected = new Set(selectedNodeIds);
  return {
    nodes: graph.nodes.filter((node) => selected.has(node.id)).map(cloneNode),
    edges: graph.edges
      .filter((edge) => selected.has(edge.source) && selected.has(edge.target))
      .map(cloneEdge),
  };
}

function counterFactory(prefix: string, used: Set<string>): () => string {
  let next = 1;
  return () => {
    let id = `${prefix}${next}`;
    while (used.has(id)) {
      next += 1;
      id = `${prefix}${next}`;
    }
    next += 1;
    return id;
  };
}

function claim(base: string, used: Set<string>): string {
  if (!used.has(base)) {
    used.add(base);
    return base;
  }
  let counter = 2;
  let id = `${base}-${counter}`;
  while (used.has(id)) {
    counter += 1;
    id = `${base}-${counter}`;
  }
  used.add(id);
  return id;
}

export function pasteClipboard(
  graph: CanvasGraph,
  clipboard: Clipboard,
  options: PasteOptions = {},
): PasteResult | null {
  if (clipboard.nodes.length === 0) return null;

  const offset = options.offset ?? CLIPBOARD_OFFSET;
  const usedNodes = new Set(graph.nodes.map((node) => node.id));
  const usedEdges = new Set(graph.edges.map((edge) => edge.id));
  const nextNodeId = counterFactory('n-', usedNodes);
  const nextEdgeId = counterFactory('e-', usedEdges);
  const createNodeId = options.createNodeId ?? (() => nextNodeId());
  const createEdgeId = options.createEdgeId ?? (() => nextEdgeId());

  const idMap = new Map<string, string>();
  const nodes = clipboard.nodes.map((node, index) => {
    const id = claim(createNodeId(index), usedNodes);
    idMap.set(node.id, id);
    return {
      ...cloneNode(node),
      id,
      position: {
        x: node.position.x + offset.x,
        y: node.position.y + offset.y,
      },
    };
  });

  const edges = clipboard.edges
    .filter((edge) => idMap.has(edge.source) && idMap.has(edge.target))
    .map((edge, index) => {
      const source = idMap.get(edge.source);
      const target = idMap.get(edge.target);
      if (source === undefined || target === undefined) {
        throw new Error(`Clipboard edge ${edge.id} references a node outside the clipboard.`);
      }
      return {
        ...cloneEdge(edge),
        id: claim(createEdgeId(index), usedEdges),
        source,
        target,
      };
    });

  return {
    graph: { ...graph, nodes: [...graph.nodes, ...nodes], edges: [...graph.edges, ...edges] },
    pastedNodeIds: nodes.map((node) => node.id),
  };
}
