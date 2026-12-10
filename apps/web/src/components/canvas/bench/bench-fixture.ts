import {
  graphV2Schema,
  type CanvasGraph,
  type GraphEdge,
  type GraphNode,
  type NodeType,
} from '@minkai/shared';

// A deterministic version-2 graph for the interactive editor gate. Each block of
// eight nodes contains a fan-out from one prompt into two enhance paths, a
// fan-in on a model, then an image branch that splits to preview, video, and
// output. Every edge uses a typed port pair the shared compatibility matrix
// accepts, so the fixture exercises the same document the server stores.

export const BENCH_DEFAULT_NODES = 200;
export const BENCH_PATTERN_SIZE = 8;

const PATTERN: readonly NodeType[] = [
  'prompt',
  'enhance',
  'enhance',
  'model',
  'upscale',
  'preview',
  'video',
  'output',
];

const COLUMN_WIDTH = 280;
const ROW_HEIGHT = 160;

function typeFor(index: number): NodeType {
  return PATTERN[index % PATTERN.length] ?? 'prompt';
}

function dataFor(type: NodeType, index: number): Record<string, unknown> {
  switch (type) {
    case 'prompt':
      return { text: `benchmark prompt ${index}` };
    case 'enhance':
      return { text: `enhance ${index}` };
    case 'model':
      return {
        modelId: 'sd-1.5',
        output: 'image',
        params: { width: 64, height: 64, steps: 4 },
        seed: index,
      };
    case 'upscale':
      return { scale: 2 };
    case 'video':
      return { modelId: 'svd-1', frames: 14 };
    case 'image-input':
    case 'preview':
    case 'output':
      return {};
  }
}

export function generateGraphV2(nodeCount: number = BENCH_DEFAULT_NODES): CanvasGraph {
  if (!Number.isInteger(nodeCount) || nodeCount < 1) {
    throw new RangeError('Benchmark node count must be a positive integer.');
  }

  const nodes: GraphNode[] = Array.from({ length: nodeCount }, (_, index) => {
    const type = typeFor(index);
    return {
      id: `bench-${index}`,
      type,
      position: {
        x: (index % BENCH_PATTERN_SIZE) * COLUMN_WIDTH,
        y: Math.floor(index / BENCH_PATTERN_SIZE) * ROW_HEIGHT,
      },
      data: dataFor(type, index),
    };
  });

  const edges: GraphEdge[] = [];
  const addEdge = (
    source: number,
    target: number,
    sourcePort: string,
    targetPort: string,
  ): void => {
    if (source >= nodeCount || target >= nodeCount) return;
    edges.push({
      id: `e-${source}-${target}-${sourcePort}-${targetPort}`,
      source: `bench-${source}`,
      sourcePort,
      target: `bench-${target}`,
      targetPort,
    });
  };

  for (let group = 0; group * BENCH_PATTERN_SIZE < nodeCount; group += 1) {
    const base = group * BENCH_PATTERN_SIZE;
    addEdge(base, base + 1, 'text', 'text');
    addEdge(base, base + 2, 'text', 'text');
    addEdge(base + 1, base + 3, 'text', 'prompt');
    addEdge(base + 2, base + 3, 'text', 'prompt');
    addEdge(base + 3, base + 4, 'result', 'image');
    addEdge(base + 4, base + 5, 'image', 'image');
    addEdge(base + 4, base + 6, 'image', 'image');
    addEdge(base + 4, base + 7, 'image', 'image');
    addEdge(base + 6, base + 7, 'video', 'video');
  }

  return graphV2Schema.parse({ version: 2, nodes, edges });
}
