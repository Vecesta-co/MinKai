import { describe, expect, it } from 'vitest';
import { CATALOG } from '@minkai/catalog';
import type { Capability, CanvasGraph } from '@minkai/shared';
import { compileGraph } from '../../../packages/workflows/src/compile';
import { buildGraphFromStudio, type StudioModelKind } from '../src/lib/studio-to-graph';

// Every catalog model Studio can show must convert into a graph the engine
// accepts. A model without an image/video terminal kind fails here loudly rather
// than disappearing from the bridge.
function kindFor(capabilities: readonly Capability[]): StudioModelKind {
  if (capabilities.includes('text-to-video') || capabilities.includes('image-to-video')) {
    return 'video';
  }
  if (capabilities.includes('text-to-image') || capabilities.includes('image-to-image')) {
    return 'image';
  }
  throw new Error(`No image/video Studio mapping for capabilities: ${capabilities.join(', ')}`);
}

function needsReference(capabilities: readonly Capability[]): boolean {
  return !capabilities.includes('text-to-image') && !capabilities.includes('text-to-video');
}

function outputEdge(graph: CanvasGraph) {
  return graph.edges.find((edge) => edge.target === 'studio-output');
}

describe('studio-to-graph catalog cross-check', () => {
  it('converts every catalog model into a catalog-known, schema-valid, compilable graph', () => {
    const seen = new Set<string>();
    for (const model of CATALOG) {
      const kind = kindFor(model.capabilities);
      const references = needsReference(model.capabilities) ? [{ assetId: 'reference-asset' }] : [];
      const graph = buildGraphFromStudio({
        modelId: model.id,
        modelKind: kind,
        params: { ...model.defaults },
        prompt: 'catalog cross-check',
        references,
      });

      const modelNode = graph.nodes.find((node) => node.type === 'model');
      expect(modelNode, `${model.id} produced no model node`).toBeDefined();
      expect(modelNode?.data.modelId).toBe(model.id);
      expect(CATALOG.some((candidate) => candidate.id === modelNode?.data.modelId)).toBe(true);
      expect(
        model.paramsSchema.safeParse(modelNode?.data.params).success,
        `${model.id} params do not match its catalog schema`,
      ).toBe(true);
      expect(outputEdge(graph)?.targetPort).toBe(kind === 'video' ? 'video' : 'image');

      // The real compiler is the authority on ports, cycles and ordering.
      expect(() => compileGraph(graph)).not.toThrow();
      seen.add(model.id);
    }

    expect(seen.size).toBe(CATALOG.length);
  });
});
