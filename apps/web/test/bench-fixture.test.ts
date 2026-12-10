import { describe, expect, it } from 'vitest';
import { graphV2Schema } from '@minkai/shared';
import {
  BENCH_DEFAULT_NODES,
  generateGraphV2,
} from '../src/components/canvas/bench/bench-fixture';

describe('bench fixture', () => {
  it('generates a deterministic 200-node graph with typed fan-out', () => {
    const first = generateGraphV2();
    const second = generateGraphV2();
    expect(first).toEqual(second);
    expect(first.nodes).toHaveLength(BENCH_DEFAULT_NODES);
    expect(first.edges).toHaveLength(225);
    expect(graphV2Schema.safeParse(first).success).toBe(true);

    const types = new Set(first.nodes.map((node) => node.type));
    expect(types.size).toBeGreaterThanOrEqual(7);
    expect(first.nodes.some((node) => node.type === 'model')).toBe(true);
    expect(first.nodes.some((node) => node.type === 'upscale')).toBe(true);

    const fanOut = first.edges.filter((edge) => edge.source === 'bench-0');
    expect(fanOut).toHaveLength(2);
    const fanIn = first.edges.filter((edge) => edge.target === 'bench-3');
    expect(fanIn).toHaveLength(2);
  });

  it('truncates cleanly at an arbitrary node count', () => {
    const graph = generateGraphV2(5);
    expect(graph.nodes).toHaveLength(5);
    expect(graph.edges).toHaveLength(5);
    expect(graphV2Schema.safeParse(graph).success).toBe(true);
    expect(graph.edges.every((edge) => Number(edge.source.split('-')[1]) < 5)).toBe(true);
    expect(graph.edges.every((edge) => Number(edge.target.split('-')[1]) < 5)).toBe(true);
  });

  it('rejects non-positive and fractional node counts', () => {
    expect(() => generateGraphV2(0)).toThrow(RangeError);
    expect(() => generateGraphV2(-1)).toThrow(RangeError);
    expect(() => generateGraphV2(2.5)).toThrow(RangeError);
  });
});
