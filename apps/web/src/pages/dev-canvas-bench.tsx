import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Background,
  ReactFlow,
  ReactFlowProvider,
  useEdgesState,
  useNodesInitialized,
  useNodesState,
  useReactFlow,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { useSearchParams } from 'react-router';
import { Badge, Button } from '@minkai/ui';
import { BENCH_DEFAULT_NODES, generateGraphV2 } from '@/components/canvas/bench/bench-fixture';
import {
  BENCH_P95_BUDGET_MS,
  installCanvasBench,
  type BenchmarkResult,
} from '@/components/canvas/bench/bench-runner';
import {
  graphToFlow,
  type CanvasFlowEdge,
  type CanvasFlowNode,
} from '@/components/canvas/graph-state';
import { canvasNodeTypes } from '@/components/canvas/node-types';

const MAX_BENCH_NODES = 1000;

function readNodeCount(raw: string | null): number {
  const parsed = Number(raw ?? BENCH_DEFAULT_NODES);
  if (!Number.isInteger(parsed) || parsed < 1) return BENCH_DEFAULT_NODES;
  return Math.min(parsed, MAX_BENCH_NODES);
}

function BenchCanvas({ nodeCount }: { nodeCount: number }) {
  const graph = useMemo(() => generateGraphV2(nodeCount), [nodeCount]);
  const initial = useMemo(() => graphToFlow(graph), [graph]);
  const [nodes, , onNodesChange] = useNodesState<CanvasFlowNode>(initial.nodes);
  const [edges, , onEdgesChange] = useEdgesState<CanvasFlowEdge>(initial.edges);
  const initialized = useNodesInitialized();
  const flow = useReactFlow<CanvasFlowNode, CanvasFlowEdge>();
  const startedRef = useRef(false);

  const [result, setResult] = useState<BenchmarkResult | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [running, setRunning] = useState(false);

  const start = useCallback(async (): Promise<void> => {
    setRunning(true);
    setFailure(null);
    try {
      setResult(await installCanvasBench(flow, { nodeCount }));
    } catch (caught) {
      setFailure(caught instanceof Error ? caught.message : 'Benchmark failed.');
    } finally {
      setRunning(false);
    }
  }, [flow, nodeCount]);

  useEffect(() => {
    if (!initialized || startedRef.current) return;
    startedRef.current = true;
    void start();
  }, [initialized, start]);

  return (
    <div className="flex h-full flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3 rounded-xl border bg-card px-3 py-2">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold">Interactive Canvas benchmark</h2>
          <p className="text-xs text-muted-foreground">
            {nodeCount} nodes · {graph.edges.length} typed edges · dev-only route
          </p>
        </div>
        <Badge variant="secondary" data-testid="bench-budget">
          p95 budget {BENCH_P95_BUDGET_MS} ms
        </Badge>
        <Button
          className="ml-auto"
          size="sm"
          onClick={() => void start()}
          disabled={running || !initialized}
        >
          {running ? 'Measuring…' : 'Run benchmark'}
        </Button>
      </div>

      {failure === null ? null : (
        <p
          role="alert"
          className="rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive"
        >
          {failure}
        </p>
      )}

      <div className="flex flex-wrap gap-4 rounded-xl border bg-card px-3 py-2 text-xs text-muted-foreground">
        {result === null ? (
          <span data-testid="bench-status">
            {running ? 'Measuring frames…' : 'Waiting for the first run…'}
          </span>
        ) : (
          <dl data-testid="bench-result" className="flex flex-wrap gap-4">
            <div>
              <dt className="inline">nodes </dt>
              <dd className="inline font-semibold text-foreground">{result.nodeCount}</dd>
            </div>
            <div>
              <dt className="inline">edges </dt>
              <dd className="inline font-semibold text-foreground">{result.edgeCount}</dd>
            </div>
            <div>
              <dt className="inline">frames </dt>
              <dd className="inline font-semibold text-foreground">{result.frames}</dd>
            </div>
            <div>
              <dt className="inline">p50 </dt>
              <dd className="inline font-semibold text-foreground">{result.p50} ms</dd>
            </div>
            <div>
              <dt className="inline">p95 </dt>
              <dd className="inline font-semibold text-foreground">{result.p95} ms</dd>
            </div>
            <div>
              <dt className="inline">max </dt>
              <dd className="inline font-semibold text-foreground">{result.max} ms</dd>
            </div>
          </dl>
        )}
      </div>

      <div className="min-h-[520px] flex-1 overflow-hidden rounded-xl border bg-background">
        <ReactFlow<CanvasFlowNode, CanvasFlowEdge>
          nodes={nodes}
          edges={edges}
          nodeTypes={canvasNodeTypes}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          nodesDraggable={false}
          nodesConnectable={false}
          fitView
        >
          <Background />
        </ReactFlow>
      </div>
    </div>
  );
}

export function DevCanvasBenchPage() {
  const [params] = useSearchParams();
  const nodeCount = readNodeCount(params.get('n'));

  return (
    <ReactFlowProvider>
      <BenchCanvas key={nodeCount} nodeCount={nodeCount} />
    </ReactFlowProvider>
  );
}
