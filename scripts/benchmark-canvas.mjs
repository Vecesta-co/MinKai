import { performance } from 'node:perf_hooks';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { graphV2Schema } from '../packages/shared/dist/index.js';
import { compileGraph } from '../packages/workflows/dist/index.js';

export const CANVAS_BUDGET_MS = 250;
const RUNS = 21;

export function createBenchmarkGraph() {
  const nodes = Array.from({ length: 200 }, (_, index) => ({
    id: `node-${index}`,
    type: 'enhance',
    position: { x: index * 20, y: 0 },
    data: { text: `benchmark node ${index}` },
  }));
  const edges = Array.from({ length: 199 }, (_, index) => ({
    id: `edge-${index}`,
    source: `node-${index}`,
    sourcePort: 'text',
    target: `node-${index + 1}`,
    targetPort: 'text',
  }));
  return { version: 2, nodes, edges };
}

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

async function main() {
  const raw = createBenchmarkGraph();
  const durations = [];
  let plan;
  for (let run = 0; run < RUNS; run += 1) {
    const startedAt = performance.now();
    const graph = graphV2Schema.parse(raw);
    plan = compileGraph(graph);
    if (run > 0) durations.push(performance.now() - startedAt);
  }
  if (plan.order.length !== 200 || plan.waves.length !== 200) {
    throw new Error('The 200-node benchmark graph did not compile into the expected chain.');
  }
  const medianMs = median(durations);
  console.log(
    `Canvas validation + compile: 200 nodes, 199 edges, ${RUNS - 1} measured runs, median ${medianMs.toFixed(1)} ms, max ${Math.max(...durations).toFixed(1)} ms.`,
  );
  console.log(`Canvas compiler budget: median <= ${CANVAS_BUDGET_MS} ms.`);
  console.log(
    'Interactive Canvas UI: NOT MEASURED — the Phase 7 editor is not implemented (MK-P9-006).',
  );
  if (medianMs > CANVAS_BUDGET_MS) {
    throw new Error('Canvas compiler median exceeds the configured budget.');
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : 'Canvas benchmark failed.');
    process.exitCode = 1;
  });
}
