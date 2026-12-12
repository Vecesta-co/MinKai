import { graphV2Schema, type CanvasGraph, type GraphEdge, type GraphNode } from '@minkai/shared';

// Studio -> Canvas bridge (Phase 7). A pure translation from the Studio form to
// the GraphV2 the existing runner already executes, so "Open in Canvas" never
// invents a second job path. Node shapes and ports come from graph.ts only.

export type StudioModelKind = 'image' | 'video';

export interface AssetRef {
  assetId: string;
}

export interface StudioGraphInput {
  modelId: string;
  modelKind: StudioModelKind;
  // Params already folded with the dedicated controls (aspect/duration/size),
  // exactly like buildJobBodies does for a Studio job.
  params: Record<string, unknown>;
  prompt: string;
  negativePrompt?: string;
  references: AssetRef[];
  seed?: number;
  // Studio can batch one prompt into N jobs; a graph runs one job per model node,
  // so this is carried for context but is not part of the execution contract.
  batchCount?: number;
}

export class StudioGraphError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'StudioGraphError';
  }
}

// Left-to-right columns: inputs, model, output. The same 280px pitch keeps the
// graph readable without React Flow needing a layout pass.
export const STUDIO_COLUMN_WIDTH = 280;
export const STUDIO_ROW_HEIGHT = 160;

interface NodeSpec {
  id: string;
  type: GraphNode['type'];
  data: Record<string, unknown>;
}

// Mirrors graph-state.ts: `<prefix>-<type>` with `-2`, `-3` suffixes when a
// second node of the same type appears. Deterministic for a given reference set.
function uniqueId(base: string, used: Set<string>): string {
  if (!used.has(base)) {
    used.add(base);
    return base;
  }
  let counter = 2;
  while (used.has(`${base}-${counter}`)) counter += 1;
  const id = `${base}-${counter}`;
  used.add(id);
  return id;
}

function centeredY(index: number, count: number): number {
  return (index - (count - 1) / 2) * STUDIO_ROW_HEIGHT;
}

function requiredText(value: string, message: string): string {
  const trimmed = value.trim();
  if (trimmed.length === 0) throw new StudioGraphError(message);
  return trimmed;
}

export function buildGraphFromStudio(input: StudioGraphInput): CanvasGraph {
  const modelId = requiredText(input.modelId, 'Choose a model before opening it in Canvas.');
  const used = new Set<string>();

  const promptId = uniqueId('studio-prompt', used);
  const modelNodeId = uniqueId('studio-model', used);
  const outputId = uniqueId('studio-output', used);

  const referenceNodes: NodeSpec[] = input.references.map((reference) => ({
    id: uniqueId('studio-image-input', used),
    type: 'image-input',
    data: {
      assetId: requiredText(reference.assetId, 'A reference image is missing its asset id.'),
    },
  }));
  const inputNodes: NodeSpec[] = [
    { id: promptId, type: 'prompt', data: { text: input.prompt } },
    ...referenceNodes,
  ];

  // Fields with no graph node of their own (seed, negative prompt, batch) ride on
  // the model node, which the runner already reads for the same job.
  const modelData: Record<string, unknown> = {
    modelId,
    params: { ...input.params },
    output: input.modelKind,
  };
  if (input.negativePrompt !== undefined && input.negativePrompt.trim().length > 0) {
    modelData.negativePrompt = input.negativePrompt;
  }
  if (input.seed !== undefined) modelData.seed = input.seed;
  if (input.batchCount !== undefined && input.batchCount > 1)
    modelData.batchCount = input.batchCount;

  const nodes: GraphNode[] = [
    ...inputNodes.map((node, index) => ({
      id: node.id,
      type: node.type,
      position: { x: 0, y: centeredY(index, inputNodes.length) },
      data: node.data,
    })),
    {
      id: modelNodeId,
      type: 'model',
      position: { x: STUDIO_COLUMN_WIDTH, y: 0 },
      data: modelData,
    },
    {
      id: outputId,
      type: 'output',
      position: { x: STUDIO_COLUMN_WIDTH * 2, y: 0 },
      data: {},
    },
  ];

  const edges: GraphEdge[] = [
    {
      id: `${promptId}->${modelNodeId}`,
      source: promptId,
      sourcePort: 'text',
      target: modelNodeId,
      targetPort: 'prompt',
    },
    ...referenceNodes.map((node) => ({
      id: `${node.id}->${modelNodeId}`,
      source: node.id,
      sourcePort: 'image',
      target: modelNodeId,
      targetPort: 'image',
    })),
    {
      id: `${modelNodeId}->${outputId}`,
      source: modelNodeId,
      sourcePort: 'result',
      target: outputId,
      targetPort: input.modelKind === 'video' ? 'video' : 'image',
    },
  ];

  // graphV2Schema runs the same port/connection validator the compiler uses, so a
  // converter regression fails here instead of in the server.
  return graphV2Schema.parse({ version: 2, nodes, edges });
}
