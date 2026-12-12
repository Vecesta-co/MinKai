import { describe, expect, it } from 'vitest';
import type { GraphNode } from '@minkai/shared';
import { canConnect, connectionProblem, portType } from '../src/components/canvas/port-validator';

const nodes: GraphNode[] = [
  { id: 'prompt', type: 'prompt', position: { x: 0, y: 0 }, data: { text: 'hello' } },
  { id: 'image', type: 'image-input', position: { x: 0, y: 100 }, data: {} },
  { id: 'model', type: 'model', position: { x: 220, y: 0 }, data: { modelId: 'sd-1.5' } },
  { id: 'video-model', type: 'model', position: { x: 220, y: 100 }, data: { output: 'video' } },
];

describe('port-validator', () => {
  it('accepts compatible port types and rejects incompatible ones', () => {
    expect(canConnect('text', 'text')).toBe(true);
    expect(canConnect('image', 'image')).toBe(true);
    expect(canConnect('video', 'video')).toBe(true);
    expect(canConnect('seed', 'number')).toBe(true);

    expect(canConnect('image', 'text')).toBe(false);
    expect(canConnect('text', 'image')).toBe(false);
    expect(canConnect('number', 'seed')).toBe(false);
    expect(canConnect('video', 'image')).toBe(false);
  });

  it('resolves a port type from the shared node schema', () => {
    expect(portType(nodes, 'image', 'image', 'output')).toBe('image');
    expect(portType(nodes, 'model', 'prompt', 'input')).toBe('text');
    expect(portType(nodes, 'model', 'result', 'output')).toBe('image');
    expect(portType(nodes, 'video-model', 'result', 'output')).toBe('video');
    expect(portType(nodes, 'missing', 'result', 'output')).toBeUndefined();
    expect(portType(nodes, 'model', 'missing', 'input')).toBeUndefined();
  });

  it('returns a message for invalid connections and null for valid ones', () => {
    expect(
      connectionProblem(nodes, {
        source: 'prompt',
        sourcePort: 'text',
        target: 'model',
        targetPort: 'prompt',
      }),
    ).toBeNull();

    expect(
      connectionProblem(nodes, {
        source: 'prompt',
        sourcePort: 'text',
        target: 'model',
        targetPort: 'image',
      }),
    ).toContain('incompatible');

    expect(
      connectionProblem(nodes, {
        source: 'prompt',
        sourcePort: 'text',
        target: 'prompt',
        targetPort: 'text',
      }),
    ).toContain('itself');
  });
});
