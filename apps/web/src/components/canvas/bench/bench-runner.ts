import type { ReactFlowInstance } from '@xyflow/react';
import type { CanvasFlowEdge, CanvasFlowNode } from '../graph-state';

// The Phase 7 interactive gate: 200 nodes, 30 pan/zoom frames, 30 drag frames.
// Frames are measured from the mutation until the next animation frame, which
// includes React's render, React Flow's layout, and the browser paint.
export const BENCH_P95_BUDGET_MS = 32;
export const BENCH_PAN_CYCLES = 30;
export const BENCH_DRAG_CYCLES = 30;
// Discarded warmup cycles repeat the measured mutations so the browser's JIT and
// raster caches settle first; timing them would measure compilation, not the
// steady-state interaction a user sees after a moment on the canvas.
const WARMUP_CYCLES = 15;
const DRAG_NODE_WINDOW = 12;

export interface BenchmarkResult {
  nodeCount: number;
  edgeCount: number;
  panCycles: number;
  dragCycles: number;
  frames: number;
  p50: number;
  p95: number;
  max: number;
}

export interface BenchmarkOptions {
  nodeCount: number;
  panCycles?: number;
  dragCycles?: number;
}

export interface FrameStats {
  p50: number;
  p95: number;
  max: number;
}

interface Viewport {
  x: number;
  y: number;
  zoom: number;
}

function rounded(value: number): number {
  return Math.round(value * 100) / 100;
}

function percentile(sorted: readonly number[], fraction: number): number {
  if (sorted.length === 0) return 0;
  const index = Math.min(
    sorted.length - 1,
    Math.max(0, Math.ceil(fraction * sorted.length) - 1),
  );
  return sorted[index] ?? 0;
}

export function summarizeFrames(frames: readonly number[]): FrameStats {
  const sorted = [...frames].sort((left, right) => left - right);
  return {
    p50: rounded(percentile(sorted, 0.5)),
    p95: rounded(percentile(sorted, 0.95)),
    max: rounded(sorted.at(-1) ?? 0),
  };
}

function nextFrame(): Promise<number> {
  return new Promise((resolve) => requestAnimationFrame(resolve));
}

function panViewport(baseline: Viewport, index: number): Viewport {
  return {
    x: baseline.x + (index % 2 === 0 ? -24 : 24),
    y: baseline.y + (index % 2 === 0 ? -16 : 16),
    zoom: index % 2 === 0 ? baseline.zoom * 0.95 : baseline.zoom * 1.05,
  };
}

function dragWindow(flow: ReactFlowInstance<CanvasFlowNode, CanvasFlowEdge>): CanvasFlowNode[] {
  return flow.getNodes().slice(0, DRAG_NODE_WINDOW);
}

async function panStep(
  flow: ReactFlowInstance<CanvasFlowNode, CanvasFlowEdge>,
  baseline: Viewport,
  index: number,
): Promise<void> {
  flow.setViewport(panViewport(baseline, index));
  await nextFrame();
}

async function dragStep(
  flow: ReactFlowInstance<CanvasFlowNode, CanvasFlowEdge>,
  targets: readonly CanvasFlowNode[],
  index: number,
): Promise<void> {
  const target = targets[index % targets.length];
  if (!target) return;
  flow.updateNode(target.id, {
    position: {
      x: target.position.x + (index % 2 === 0 ? 12 : -12),
      y: target.position.y + (index % 2 === 0 ? 8 : -8),
    },
  });
  await nextFrame();
}

export async function runCanvasBench(
  flow: ReactFlowInstance<CanvasFlowNode, CanvasFlowEdge>,
  { nodeCount, panCycles = BENCH_PAN_CYCLES, dragCycles = BENCH_DRAG_CYCLES }: BenchmarkOptions,
): Promise<BenchmarkResult> {
  flow.setViewport({ x: 0, y: 0, zoom: 1 });
  await nextFrame();
  const baseline = flow.getViewport();

  for (let index = 0; index < WARMUP_CYCLES; index += 1) {
    await panStep(flow, baseline, index);
  }
  const targets = dragWindow(flow);
  for (let index = 0; index < WARMUP_CYCLES; index += 1) {
    await dragStep(flow, targets, index);
  }
  flow.setViewport(baseline);
  await nextFrame();

  const frames: number[] = [];

  for (let index = 0; index < panCycles; index += 1) {
    const start = performance.now();
    flow.setViewport(panViewport(baseline, index));
    const end = await nextFrame();
    frames.push(end - start);
  }

  for (let index = 0; index < dragCycles; index += 1) {
    const target = targets[index % targets.length];
    if (!target) continue;
    const start = performance.now();
    flow.updateNode(target.id, {
      position: {
        x: target.position.x + (index % 2 === 0 ? 12 : -12),
        y: target.position.y + (index % 2 === 0 ? 8 : -8),
      },
    });
    const end = await nextFrame();
    frames.push(end - start);
  }

  flow.setViewport(baseline);
  const stats = summarizeFrames(frames);

  return {
    nodeCount,
    edgeCount: flow.getEdges().length,
    panCycles,
    dragCycles,
    frames: frames.length,
    ...stats,
  };
}

declare global {
  interface Window {
    __minkai_canvas_bench?: Promise<BenchmarkResult>;
  }
}

export function installCanvasBench(
  flow: ReactFlowInstance<CanvasFlowNode, CanvasFlowEdge>,
  options: BenchmarkOptions,
): Promise<BenchmarkResult> {
  const promise = runCanvasBench(flow, options);
  window.__minkai_canvas_bench = promise;
  return promise;
}
