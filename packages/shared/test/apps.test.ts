import { describe, expect, it } from 'vitest';
import {
  APP_FILE_VERSION,
  AppValidationError,
  applyAppValues,
  buildAppForm,
  MAX_JSON_BYTES,
  parseAppDefinition,
  parseAppFile,
  SafeJsonError,
  serializeApp,
  type AppDefinition,
} from '../src/index.js';

function rawApp() {
  return {
    version: APP_FILE_VERSION,
    id: 'lantern-study',
    name: 'Lantern Study',
    description: 'A quiet cinematic lantern scene.',
    category: 'image' as const,
    tags: ['cinematic', 'demo'],
    graph: {
      version: 2,
      nodes: [
        {
          id: 'prompt',
          type: 'prompt',
          position: { x: 0, y: 0 },
          data: { text: 'A paper lantern at dusk' },
        },
        {
          id: 'model',
          type: 'model',
          position: { x: 260, y: 0 },
          data: { modelId: 'sd-1.5', params: { steps: 20, style: 'cinematic' }, seed: 42 },
        },
        { id: 'output', type: 'output', position: { x: 520, y: 0 }, data: {} },
      ],
      edges: [
        { id: 'e1', source: 'prompt', sourcePort: 'text', target: 'model', targetPort: 'prompt' },
        { id: 'e2', source: 'model', sourcePort: 'result', target: 'output', targetPort: 'image' },
      ],
    },
    fields: [
      {
        id: 'prompt',
        nodeId: 'prompt',
        path: 'text',
        type: 'textarea' as const,
        label: 'Scene',
        defaultValue: 'A paper lantern at dusk',
        required: true,
        help: 'Describe the subject and setting.',
        minLength: 3,
        maxLength: 8000,
      },
      {
        id: 'steps',
        nodeId: 'model',
        path: 'params.steps',
        type: 'number' as const,
        label: 'Steps',
        defaultValue: 20,
        required: true,
        help: 'More steps take longer.',
        min: 1,
        max: 50,
        step: 1,
      },
      {
        id: 'style',
        nodeId: 'model',
        path: 'params.style',
        type: 'select' as const,
        label: 'Style',
        defaultValue: 'cinematic',
        required: true,
        help: 'Choose a visual treatment.',
        options: [
          { label: 'Cinematic', value: 'cinematic' },
          { label: 'Natural', value: 'natural' },
        ],
      },
      {
        id: 'seed',
        nodeId: 'model',
        path: 'seed',
        type: 'seed' as const,
        label: 'Seed',
        defaultValue: 42,
        required: false,
        help: 'Use the same seed to repeat a composition.',
      },
    ],
  };
}

function validApp(): AppDefinition {
  return parseAppDefinition(rawApp());
}

describe('App definitions and forms', () => {
  it('parses a versioned App and builds a labelled, constrained form', () => {
    const app = validApp();
    const form = buildAppForm(app);
    expect(form).toHaveLength(4);
    expect(form[0]).toMatchObject({
      id: 'prompt',
      label: 'Scene',
      type: 'textarea',
      minLength: 3,
      help: 'Describe the subject and setting.',
    });
    expect(form[1]).toMatchObject({ id: 'steps', defaultValue: 20, min: 1, max: 50, step: 1 });
    expect(form[2]?.options).toEqual([
      { label: 'Cinematic', value: 'cinematic' },
      { label: 'Natural', value: 'natural' },
    ]);
  });

  it('rejects defaults that violate type or constraints', () => {
    const belowMinimum = rawApp();
    belowMinimum.fields[1]!.defaultValue = 0;
    expect(() => parseAppDefinition(belowMinimum)).toThrow(/Invalid default for steps/);

    const invalidChoice = rawApp();
    invalidChoice.fields[2]!.defaultValue = 'not-a-style';
    expect(() => parseAppDefinition(invalidChoice)).toThrow(/Invalid default for style/);

    const invalidSeed = rawApp();
    invalidSeed.fields[3]!.defaultValue = -1;
    expect(() => parseAppDefinition(invalidSeed)).toThrow(/Invalid default for seed/);
  });

  it('rejects duplicate fields, missing nodes and missing paths', () => {
    const duplicate = rawApp();
    duplicate.fields[1]!.id = 'prompt';
    expect(() => parseAppDefinition(duplicate)).toThrow(/Duplicate field id prompt/);

    const missingNode = rawApp();
    missingNode.fields[0]!.nodeId = 'missing';
    expect(() => parseAppDefinition(missingNode)).toThrow(/missing node/);

    const missingPath = rawApp();
    missingPath.fields[0]!.path = 'title';
    expect(() => parseAppDefinition(missingPath)).toThrow(/missing data path/);
  });

  it('applies typed values to a cloned graph without mutating the App', () => {
    const app = validApp();
    const graph = applyAppValues(app, {
      prompt: 'A brass lantern in the rain',
      steps: 32,
      style: 'natural',
      seed: 7,
    });
    expect(graph.nodes.find((node) => node.id === 'prompt')?.data.text).toBe(
      'A brass lantern in the rain',
    );
    expect(graph.nodes.find((node) => node.id === 'model')?.data.params).toEqual({
      steps: 32,
      style: 'natural',
    });
    expect(graph.nodes.find((node) => node.id === 'model')?.data.seed).toBe(7);
    expect(app.graph.nodes.find((node) => node.id === 'prompt')?.data.text).toBe(
      'A paper lantern at dusk',
    );
  });

  it('uses defaults for omitted fields and rejects unknown or invalid input', () => {
    const app = validApp();
    expect(applyAppValues(app, {}).nodes.find((node) => node.id === 'model')?.data.seed).toBe(42);
    expect(() => applyAppValues(app, { surprise: true })).toThrow(AppValidationError);
    expect(() => applyAppValues(app, { steps: 99 })).toThrow(/Steps: Must be at most 50/);
    expect(() => applyAppValues(app, { seed: 1.5 })).toThrow(
      /Seed: Expected a non-negative 32-bit integer/,
    );
  });

  it('migrates legacy graphs and round-trips canonical App files', () => {
    const legacy = rawApp();
    const migrated = parseAppDefinition({
      ...legacy,
      graph: {
        version: 1,
        nodes: legacy.graph.nodes.map(({ position, ...node }) => ({
          ...node,
          x: position.x,
          y: position.y,
        })),
        edges: legacy.graph.edges.map(({ source, sourcePort, target, targetPort, ...edge }) => ({
          ...edge,
          from: source,
          fromPort: sourcePort,
          to: target,
          toPort: targetPort,
        })),
      },
    });
    expect(migrated.graph.version).toBe(2);
    const text = serializeApp(migrated);
    expect(parseAppFile(text)).toEqual(migrated);
  });

  it('rejects unknown App and graph versions', () => {
    expect(() => parseAppDefinition({ ...rawApp(), version: 99 })).toThrow();
    const raw = rawApp();
    expect(() => parseAppDefinition({ ...raw, graph: { ...raw.graph, version: 99 } })).toThrow(
      /Unsupported graph version/,
    );
  });
});

describe('App file safety', () => {
  it('rejects malformed and oversized files with typed errors', () => {
    expect(() => parseAppFile('{not json')).toThrow(SafeJsonError);
    try {
      parseAppFile(' '.repeat(MAX_JSON_BYTES + 1));
      throw new Error('Expected oversized file rejection.');
    } catch (error) {
      expect(error).toBeInstanceOf(SafeJsonError);
      expect((error as SafeJsonError).code).toBe('TOO_LARGE');
    }
  });

  it('rejects executable-looking text and prototype keys', () => {
    const script = rawApp();
    script.name = '<script>alert(1)</script>';
    expect(() => parseAppDefinition(script)).toThrow(/executable-looking content/);

    const polluted = rawApp();
    const unsafeData: Record<string, unknown> = {
      ...polluted.graph.nodes[0]!.data,
      ['__proto__']: 'owned',
    };
    polluted.graph.nodes[0]!.data = unsafeData;
    expect(() => parseAppDefinition(polluted)).toThrow(/Unsafe object key/);
  });
});
