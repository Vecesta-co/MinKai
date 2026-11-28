import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { createServer } from 'node:net';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { performance } from 'node:perf_hooks';
import { z } from 'zod';

export const COLD_START_BUDGET_MS = 5_000;
const READY_TIMEOUT_MS = 10_000;
const healthSchema = z.object({ status: z.literal('ok') });
const serverEntry = fileURLToPath(new URL('../apps/server/dist/main.js', import.meta.url));

export function median(values) {
  if (values.length === 0) throw new Error('Cannot take the median of an empty list.');
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[middle - 1] + sorted[middle]) / 2 : sorted[middle];
}

function delay(ms) {
  return new Promise((resolveDelay) => setTimeout(resolveDelay, ms));
}

async function reservePort() {
  const server = createServer();
  await new Promise((resolveListen, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolveListen);
  });
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Could not reserve a TCP port.');
  await new Promise((resolveClose, reject) => {
    server.close((error) => (error ? reject(error) : resolveClose()));
  });
  return address.port;
}

async function waitForHealth(child, url, startedAt) {
  let lastError = 'no response';
  while (performance.now() - startedAt < READY_TIMEOUT_MS) {
    if (child.exitCode !== null) {
      throw new Error(`Server exited before becoming ready with code ${child.exitCode}.`);
    }
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(250) });
      if (!response.ok) throw new Error(`Health returned HTTP ${response.status}.`);
      const health = healthSchema.parse(await response.json());
      if (health.status !== 'ok') throw new Error('Health did not report ok.');
      return performance.now() - startedAt;
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
    }
    await delay(25);
  }
  throw new Error(`Server did not become ready within ${READY_TIMEOUT_MS} ms: ${lastError}`);
}

async function stopChild(child) {
  if (child.exitCode !== null) return;
  const exited = new Promise((resolveExit) => child.once('exit', resolveExit));
  child.kill('SIGTERM');
  await Promise.race([exited, delay(2_000)]);
  if (child.exitCode === null) {
    child.kill('SIGKILL');
    await Promise.race([exited, delay(2_000)]);
  }
}

export async function measureColdStart() {
  const port = await reservePort();
  const dataDir = await mkdtemp(join(tmpdir(), 'minkai-startup-'));
  const child = spawn(process.execPath, [serverEntry], {
    cwd: fileURLToPath(new URL('../', import.meta.url)),
    env: {
      ...process.env,
      HOST: '127.0.0.1',
      PORT: String(port),
      DATA_DIR: dataDir,
      WEB_ORIGIN: 'http://127.0.0.1:5173',
      MINKAI_MASTER_KEY: randomBytes(32).toString('hex'),
      LOG_LEVEL: 'silent',
    },
    stdio: ['ignore', 'ignore', 'pipe'],
    windowsHide: true,
  });
  let output = '';
  child.stderr.on('data', (chunk) => {
    output = (output + String(chunk)).slice(-64_000);
  });
  const startedAt = performance.now();
  try {
    return await waitForHealth(child, `http://127.0.0.1:${port}/api/health`, startedAt);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(output ? `${message}\n${output}` : message);
  } finally {
    await stopChild(child);
    await rm(dataDir, { recursive: true, force: true });
  }
}

async function main() {
  const durations = [];
  for (let run = 1; run <= 3; run += 1) {
    const duration = await measureColdStart();
    durations.push(duration);
    console.log(`Cold start ${run}: ${duration.toFixed(0)} ms`);
  }
  const medianMs = median(durations);
  console.log(
    `Cold-start budget: median <= ${COLD_START_BUDGET_MS} ms (actual ${medianMs.toFixed(0)} ms).`,
  );
  if (medianMs > COLD_START_BUDGET_MS) {
    throw new Error('Cold-start median exceeds the configured budget.');
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : 'Cold-start check failed.');
    process.exitCode = 1;
  });
}
