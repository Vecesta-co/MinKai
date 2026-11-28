import { randomBytes } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { MockProvider } from '@minkai/providers';
import type { CreateJobBody } from '@minkai/shared';
import { AssetStore } from '../../src/assets/store.js';
import { openDb } from '../../src/db/index.js';
import { runMigrations } from '../../src/db/migrate.js';
import { JobEngine } from '../../src/jobs/engine.js';
import { listJobRows } from '../../src/jobs/queue.js';
import { ProviderRegistry, type ProviderDefinition } from '../../src/providers/registry.js';
import { SseManager } from '../../src/sse.js';
import { KeyVault } from '../../src/vault/store.js';

const JOB_COUNT = 500;
const migrations = fileURLToPath(new URL('../../drizzle', import.meta.url));

interface Runtime {
  db: ReturnType<typeof openDb>['db'];
  client: ReturnType<typeof openDb>['client'];
  assets: AssetStore;
  engine: JobEngine;
  sse: SseManager;
}

interface DrainReport {
  recovered: number;
  jobs: { id: string; status: string }[];
  assetJobIds: (string | null)[];
}

interface InspectReport {
  statuses: string[];
  running: number;
  assets: number;
}

function providerDefinition(): ProviderDefinition {
  const models = [
    { id: 'sd-1.5', name: 'Stable Diffusion 1.5', capability: 'text-to-image' as const },
  ];
  return {
    id: 'mock-local',
    displayName: 'Soak Mock',
    kind: 'local',
    requiresKey: false,
    capabilities: ['text-to-image'],
    models,
    create: () =>
      new MockProvider({
        id: 'mock-local',
        kind: 'local',
        latencyMs: 20,
        capabilities: ['text-to-image'],
        models,
      }),
  };
}

async function makeRuntime(dataDir: string): Promise<Runtime> {
  const { db, client } = openDb(dataDir);
  await runMigrations(db, migrations);
  const assets = new AssetStore(dataDir, db);
  const sse = new SseManager(1000);
  const engine = new JobEngine({
    db,
    registry: new ProviderRegistry([providerDefinition()]),
    vault: new KeyVault(db, randomBytes(32)),
    assets,
    sse,
    concurrency: { 'mock-local': 16 },
    maxAttempts: 3,
    backoffBaseMs: 10,
    backoffCapMs: 100,
    tickMs: 5,
  });
  return { db, client, assets, engine, sse };
}

function closeRuntime(runtime: Runtime): void {
  runtime.engine.stop();
  runtime.sse.close();
  runtime.client.close();
}

function jobBody(seed: number): CreateJobBody {
  return {
    providerId: 'mock-local',
    modelId: 'sd-1.5',
    capability: 'text-to-image',
    prompt: `soak job ${seed}`,
    params: { width: 64, height: 64, steps: 1, guidance: 1 },
    inputs: [],
    seed,
  };
}

async function seed(dataDir: string): Promise<string[]> {
  const runtime = await makeRuntime(dataDir);
  try {
    const ids: string[] = [];
    for (let i = 0; i < JOB_COUNT; i += 1) {
      ids.push((await runtime.engine.createJob(jobBody(i + 1))).id);
    }
    return ids;
  } finally {
    closeRuntime(runtime);
  }
}

async function runUntilKilled(dataDir: string, marker: string): Promise<never> {
  const runtime = await makeRuntime(dataDir);
  const insert = runtime.assets.insert.bind(runtime.assets);
  let paused = false;
  runtime.assets.insert = async (...args) => {
    await insert(...args);
    if (!paused) {
      paused = true;
      writeFileSync(marker, 'asset row inserted before commit');
      await new Promise<void>(() => undefined);
    }
  };
  await runtime.engine.start();
  setInterval(() => undefined, 1000);
  return await new Promise<never>(() => undefined);
}

async function drain(dataDir: string): Promise<DrainReport> {
  const runtime = await makeRuntime(dataDir);
  try {
    const recovered = await runtime.engine.recover();
    const deadline = Date.now() + 90_000;
    for (;;) {
      await runtime.engine.tick();
      const jobs = await listJobRows(runtime.db);
      if (
        jobs.every(
          (job) =>
            job.status === 'succeeded' || job.status === 'failed' || job.status === 'canceled',
        )
      ) {
        const assets = await runtime.assets.listAll();
        return {
          recovered,
          jobs: jobs.map((job) => ({ id: job.id, status: job.status })),
          assetJobIds: assets.map((asset) => asset.jobId),
        };
      }
      if (Date.now() >= deadline) throw new Error(`Soak drain timed out with ${jobs.length} jobs.`);
      await delay(5);
    }
  } finally {
    closeRuntime(runtime);
  }
}

async function inspect(dataDir: string): Promise<InspectReport> {
  const { db, client } = openDb(dataDir);
  try {
    const jobs = await listJobRows(db);
    const assets = await new AssetStore(dataDir, db).listAll();
    return {
      statuses: jobs.map((job) => job.status),
      running: jobs.filter((job) => job.status === 'running').length,
      assets: assets.length,
    };
  } finally {
    client.close();
  }
}

async function main(): Promise<void> {
  const [mode, dataDir, marker] = process.argv.slice(2);
  if ((mode !== 'seed' && mode !== 'run' && mode !== 'drain' && mode !== 'inspect') || !dataDir) {
    throw new Error('Usage: jobs-soak-worker.ts <seed|run|drain|inspect> <dataDir> [marker]');
  }
  if (mode === 'seed') process.stdout.write(JSON.stringify({ ids: await seed(dataDir) }));
  else if (mode === 'run') {
    if (!marker) throw new Error('Run mode requires a crash marker path.');
    await runUntilKilled(dataDir, marker);
  } else if (mode === 'drain') process.stdout.write(JSON.stringify(await drain(dataDir)));
  else process.stdout.write(JSON.stringify(await inspect(dataDir)));
}

await main();
