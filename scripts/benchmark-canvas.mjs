import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { graphV2Schema } from '../packages/shared/dist/index.js';
import { compileGraph } from '../packages/workflows/dist/index.js';

export const CANVAS_BUDGET_MS = 250;
// Mirrors BENCH_P95_BUDGET_MS in apps/web/src/components/canvas/bench/bench-runner.ts.
export const UI_P95_BUDGET_MS = 32;
const RUNS = 21;
const BENCH_NODES = 200;
const WEB_PORT = 5176;
const API_PORT = 8791;
const WEB_URL = `http://127.0.0.1:${WEB_PORT}`;
const API_URL = `http://127.0.0.1:${API_PORT}`;
const root = fileURLToPath(new URL('..', import.meta.url));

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

function benchmarkCompiler() {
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
  if (medianMs > CANVAS_BUDGET_MS) {
    throw new Error('Canvas compiler median exceeds the configured budget.');
  }
}

function spawnManaged(label, script, args, options) {
  const child = spawn(process.execPath, [script, ...args], {
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
    ...options,
  });
  const service = { label, child, output: '' };
  const capture = (chunk) => {
    service.output = `${service.output}${chunk.toString()}`.slice(-8192);
  };
  child.stdout.on('data', capture);
  child.stderr.on('data', capture);
  return service;
}

async function waitForUrl(url, service, timeoutMs = 60000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (service.child.exitCode !== null) {
      throw new Error(
        `${service.label} exited with code ${service.child.exitCode}.\n${service.output}`,
      );
    }
    try {
      const response = await fetch(url);
      if (response.ok) return;
    } catch {
      // A process can accept connections before its startup promise resolves.
    }
    await new Promise((resolveWait) => setTimeout(resolveWait, 100));
  }
  throw new Error(
    `${service.label} did not become ready within ${timeoutMs} ms.\n${service.output}`,
  );
}

async function stopManaged(service) {
  if (!service) return;
  const { child } = service;
  if (child.exitCode !== null || child.signalCode !== null) return;
  const exited = new Promise((resolveExit) => child.once('exit', resolveExit));
  child.kill('SIGTERM');
  await Promise.race([exited, new Promise((resolveWait) => setTimeout(resolveWait, 5000))]);
  if (child.exitCode === null && child.signalCode === null) {
    child.kill('SIGKILL');
    await Promise.race([exited, new Promise((resolveWait) => setTimeout(resolveWait, 5000))]);
  }
}

async function startServices(dataDir) {
  const server = spawnManaged('server', join(root, 'apps/server/dist/main.js'), [], {
    env: {
      ...process.env,
      HOST: '127.0.0.1',
      PORT: String(API_PORT),
      DATA_DIR: dataDir,
      WEB_ORIGIN: WEB_URL,
      LOG_LEVEL: 'warn',
    },
  });
  await waitForUrl(`${API_URL}/api/health`, server);

  const web = spawnManaged(
    'web',
    join(root, 'apps/web/node_modules/vite/bin/vite.js'),
    ['--host', '127.0.0.1', '--port', String(WEB_PORT), '--strictPort'],
    {
      cwd: join(root, 'apps/web'),
      env: { ...process.env, MINKAI_API_ORIGIN: API_URL },
    },
  );
  await waitForUrl(WEB_URL, web);
  return [server, web];
}

async function measureBrowser(browserType, name) {
  const browser = await browserType.launch();
  try {
    const context = await browser.newContext();
    // The bench route lives inside the app shell; skip the first-run wizard so
    // it cannot overlay the canvas while frames are being measured.
    await context.addInitScript(() => localStorage.setItem('minkai:onboarding:v1', 'done'));
    const page = await context.newPage();
    const pageErrors = [];
    page.on('pageerror', (error) => pageErrors.push(error.message));

    await page.goto(`${WEB_URL}/dev/canvas-bench?n=${BENCH_NODES}`, {
      waitUntil: 'domcontentloaded',
    });
    await page
      .getByRole('heading', { name: 'Interactive Canvas benchmark' })
      .waitFor({ state: 'visible', timeout: 60000 });
    await page.waitForFunction(() => window.__minkai_canvas_bench !== undefined, undefined, {
      timeout: 60000,
    });
    const result = await page.evaluate(() => window.__minkai_canvas_bench);
    if (pageErrors.length > 0) {
      throw new Error(`${name} reported page errors: ${pageErrors.join('; ')}`);
    }
    if (
      typeof result !== 'object' ||
      result === null ||
      typeof result.p50 !== 'number' ||
      typeof result.p95 !== 'number' ||
      typeof result.max !== 'number'
    ) {
      throw new Error(`${name} did not return a benchmark result.`);
    }
    if (result.nodeCount !== BENCH_NODES) {
      throw new Error(`${name} measured ${result.nodeCount} nodes instead of ${BENCH_NODES}.`);
    }
    return result;
  } finally {
    await browser.close();
  }
}

async function benchmarkInteractive() {
  const { chromium, firefox } = await import('@playwright/test');
  const dataDir = await mkdtemp(join(tmpdir(), 'minkai canvas bench '));
  let services = [];
  try {
    services = await startServices(dataDir);
    const failures = [];
    for (const [name, browserType] of [
      ['chromium', chromium],
      ['firefox', firefox],
    ]) {
      const result = await measureBrowser(browserType, name);
      const pass = result.p95 <= UI_P95_BUDGET_MS;
      console.log(
        `Interactive Canvas UI (${name}): ${result.nodeCount} nodes, ${result.frames} frames, ` +
          `p50 ${result.p50} ms, p95 ${result.p95} ms, max ${result.max} ms — ` +
          `${pass ? 'PASS' : 'FAIL'} (p95 <= ${UI_P95_BUDGET_MS} ms).`,
      );
      if (!pass) failures.push(`${name} p95 ${result.p95} ms`);
    }
    if (failures.length > 0) {
      throw new Error(`Interactive Canvas p95 budget exceeded: ${failures.join(', ')}.`);
    }
  } finally {
    for (const service of services) await stopManaged(service);
    await rm(dataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
}

async function main() {
  benchmarkCompiler();
  await benchmarkInteractive();
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : 'Canvas benchmark failed.');
    process.exitCode = 1;
  });
}
