import { checkConnection, type CanvasGraph, type GraphNode } from '@minkai/shared';

// Graph -> execution plan (Phase 7). Pure: no I/O, no Node built-ins, so the same
// module can run in the server and (via the catalog) the browser bundle. Cache
// keys are content fingerprints for invalidation, not security hashes.

export type CompileErrorCode = 'cycle' | 'invalid-connection';

export class CompileError extends Error {
  constructor(
    readonly code: CompileErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'CompileError';
  }
}

export interface PlanInput {
  port: string;
  source: string;
  sourcePort: string;
}

export interface ExecutionPlan {
  // Topological order; nodes in the same wave have no dependency on each other
  // and may run in parallel.
  order: string[];
  waves: string[][];
  // Stable per-node cache key: a fingerprint of the node's own config plus the
  // keys of everything feeding it, so an upstream change invalidates downstream.
  keys: Record<string, string>;
  inputs: Record<string, PlanInput[]>;
}

// FNV-1a 64-bit over a canonical string. Deterministic across runs and platforms.
export function stableHash(input: string): string {
  let hash = 14695981039346656037n;
  const prime = 1099511628211n;
  const mask = 0xffffffffffffffffn;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= BigInt(input.charCodeAt(i));
    hash = (hash * prime) & mask;
  }
  return hash.toString(16).padStart(16, '0');
}

// JSON with recursively sorted object keys so key order never changes the hash.
export function canonical(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value ?? null);
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonical(v)}`).join(',')}}`;
}

export function nodeCacheKey(
  node: GraphNode,
  inputs: readonly PlanInput[],
  upstreamKeys: Record<string, string>,
): string {
  const feeds = [...inputs]
    .sort((a, b) =>
      a.port === b.port
        ? a.source === b.source
          ? a.sourcePort.localeCompare(b.sourcePort)
          : a.source.localeCompare(b.source)
        : a.port.localeCompare(b.port),
    )
    .map((input) => ({
      port: input.port,
      from: `${upstreamKeys[input.source] ?? '?'}:${input.sourcePort}`,
    }));
  return stableHash(canonical({ type: node.type, data: node.data, inputs: feeds }));
}

export function compileGraph(graph: CanvasGraph): ExecutionPlan {
  const nodes = new Map(graph.nodes.map((node) => [node.id, node]));
  const inputs: Record<string, PlanInput[]> = {};
  const dependents = new Map<string, string[]>();
  const indegree = new Map<string, number>();
  for (const node of graph.nodes) {
    inputs[node.id] = [];
    dependents.set(node.id, []);
    indegree.set(node.id, 0);
  }
  for (const edge of graph.edges) {
    const check = checkConnection(graph.nodes, edge);
    if (!check.ok)
      throw new CompileError('invalid-connection', check.reason ?? 'Invalid connection.');
    inputs[edge.target]?.push({
      port: edge.targetPort,
      source: edge.source,
      sourcePort: edge.sourcePort,
    });
    dependents.get(edge.source)?.push(edge.target);
    indegree.set(edge.target, (indegree.get(edge.target) ?? 0) + 1);
  }

  const order: string[] = [];
  const waves: string[][] = [];
  let ready = graph.nodes
    .filter((node) => (indegree.get(node.id) ?? 0) === 0)
    .map((node) => node.id);
  while (ready.length > 0) {
    waves.push(ready);
    order.push(...ready);
    const next: string[] = [];
    for (const id of ready) {
      for (const dependent of dependents.get(id) ?? []) {
        const remaining = (indegree.get(dependent) ?? 0) - 1;
        indegree.set(dependent, remaining);
        if (remaining === 0) next.push(dependent);
      }
    }
    ready = next;
  }
  if (order.length !== graph.nodes.length) {
    const inCycle = graph.nodes.filter((node) => !order.includes(node.id)).map((node) => node.id);
    throw new CompileError(
      'cycle',
      `Graph has a cycle involving: ${inCycle.join(', ')}. Remove the loop before running.`,
    );
  }

  const keys: Record<string, string> = {};
  for (const id of order) {
    const node = nodes.get(id);
    if (node) keys[id] = nodeCacheKey(node, inputs[id] ?? [], keys);
  }
  return { order, waves, keys, inputs };
}
