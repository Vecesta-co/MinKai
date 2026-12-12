import { describe, expect, it } from 'vitest';
import type { CanvasGraph } from '@minkai/shared';
import { compileGraph } from '../../../packages/workflows/src/compile';
import {
  buildGraphFromStudio,
  StudioGraphError,
  STUDIO_COLUMN_WIDTH,
  STUDIO_ROW_HEIGHT,
  type StudioGraphInput,
} from '../src/lib/studio-to-graph';

const BASE: StudioGraphInput = {
  modelId: 'sd-1.5',
  modelKind: 'image',
  params: { width: 512, height: 512, steps: 20, guidance: 7.5 },
  prompt: 'a quiet harbor at dawn',
  references: [],
};

function build(overrides: Partial<StudioGraphInput> = {}): CanvasGraph {
  return buildGraphFromStudio({ ...BASE, ...overrides });
}

function nodesOf(graph: CanvasGraph, type: string): CanvasGraph['nodes'] {
  return graph.nodes.filter((node) => node.type === type);
}

describe('buildGraphFromStudio', () => {
  it('builds an image graph of prompt -> model -> image output', () => {
    const graph = build();
    expect(graph.version).toBe(2);
    expect(graph.nodes.map((node) => node.type)).toEqual(['prompt', 'model', 'output']);
    expect(nodesOf(graph, 'prompt')[0]?.data.text).toBe('a quiet harbor at dawn');
    const model = nodesOf(graph, 'model')[0];
    expect(model?.data).toMatchObject({
      modelId: 'sd-1.5',
      output: 'image',
      params: { width: 512, height: 512, steps: 20, guidance: 7.5 },
    });
    expect(graph.edges).toEqual([
      {
        id: 'studio-prompt->studio-model',
        source: 'studio-prompt',
        sourcePort: 'text',
        target: 'studio-model',
        targetPort: 'prompt',
      },
      {
        id: 'studio-model->studio-output',
        source: 'studio-model',
        sourcePort: 'result',
        target: 'studio-output',
        targetPort: 'image',
      },
    ]);
  });

  it('routes a video model result into the output video port', () => {
    const graph = build({ modelKind: 'video' });
    expect(nodesOf(graph, 'model')[0]?.data.output).toBe('video');
    expect(graph.edges.at(-1)).toMatchObject({
      sourcePort: 'result',
      targetPort: 'video',
    });
  });

  it('adds one image input per reference and connects each to the model', () => {
    const one = build({ references: [{ assetId: 'asset-1' }] });
    expect(nodesOf(one, 'image-input')).toHaveLength(1);
    expect(nodesOf(one, 'image-input')[0]?.data.assetId).toBe('asset-1');

    const many = build({
      references: [{ assetId: 'a' }, { assetId: 'b' }, { assetId: 'c' }],
    });
    const inputs = nodesOf(many, 'image-input');
    expect(inputs.map((node) => node.id)).toEqual([
      'studio-image-input',
      'studio-image-input-2',
      'studio-image-input-3',
    ]);
    expect(inputs.map((node) => node.data.assetId)).toEqual(['a', 'b', 'c']);
    const referenceEdges = many.edges.filter(
      (edge) => edge.target === 'studio-model' && edge.targetPort === 'image',
    );
    expect(referenceEdges).toHaveLength(3);
    expect(referenceEdges.map((edge) => edge.source)).toEqual(inputs.map((node) => node.id));
    expect(referenceEdges.every((edge) => edge.sourcePort === 'image')).toBe(true);
  });

  it('keeps an empty prompt as an empty prompt node', () => {
    const graph = build({ prompt: '' });
    expect(nodesOf(graph, 'prompt')[0]?.data.text).toBe('');
    expect(compileGraph(graph).order).toContain('studio-model');
  });

  it('passes params through without sharing the caller object', () => {
    const params = { width: 512, height: 512, steps: 20, guidance: 7.5 };
    const graph = build({ params });
    const model = nodesOf(graph, 'model')[0];
    expect(model?.data.params).toEqual(params);
    expect(model?.data.params).not.toBe(params);
    params.steps = 99;
    expect((model?.data.params as Record<string, unknown>).steps).toBe(20);
  });

  it('carries negative prompt, seed and batch on the model node', () => {
    const graph = build({ negativePrompt: 'blurry', seed: 42, batchCount: 4 });
    const model = nodesOf(graph, 'model')[0];
    expect(model?.data.negativePrompt).toBe('blurry');
    expect(model?.data.seed).toBe(42);
    expect(model?.data.batchCount).toBe(4);
  });

  it('produces deterministic ids and a left-to-right, non-overlapping layout', () => {
    const input: StudioGraphInput = {
      ...BASE,
      references: [{ assetId: 'a' }, { assetId: 'b' }],
    };
    const first = buildGraphFromStudio(input);
    const second = buildGraphFromStudio(input);
    expect(second).toEqual(first);

    expect(first.nodes.find((node) => node.type === 'model')?.position).toEqual({
      x: STUDIO_COLUMN_WIDTH,
      y: 0,
    });
    expect(first.nodes.find((node) => node.type === 'output')?.position).toEqual({
      x: STUDIO_COLUMN_WIDTH * 2,
      y: 0,
    });

    // Prompt plus two references share the first column, centered on y = 0.
    const inputs = first.nodes.filter((node) => node.position.x === 0);
    expect(inputs.map((node) => node.position.y)).toEqual([
      -STUDIO_ROW_HEIGHT,
      0,
      STUDIO_ROW_HEIGHT,
    ]);
    const positions = first.nodes.map((node) => `${node.position.x},${node.position.y}`);
    expect(new Set(positions).size).toBe(positions.length);
  });

  it('rejects a missing model or reference asset id', () => {
    expect(() => build({ modelId: '   ' })).toThrow(StudioGraphError);
    expect(() => build({ references: [{ assetId: ' ' }] })).toThrow(StudioGraphError);
  });

  it('compiles with the real compiler without errors', () => {
    const graph = build();
    const plan = compileGraph(graph);
    expect(plan.order).toHaveLength(graph.nodes.length);
    expect(plan.order.indexOf('studio-prompt')).toBeLessThan(plan.order.indexOf('studio-model'));
    expect(plan.order.indexOf('studio-model')).toBeLessThan(plan.order.indexOf('studio-output'));
    expect(plan.waves[0]).toEqual(['studio-prompt']);
    expect(plan.waves.at(-1)).toEqual(['studio-output']);
  });
});
