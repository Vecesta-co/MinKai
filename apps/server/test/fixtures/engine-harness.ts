import { randomBytes } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MockProvider, type MockFailure } from '@minkai/providers';
import type { CreateJobBody, Job } from '@minkai/shared';
import { AssetStore } from '../../src/assets/store.js';
import { openDb, type Db } from '../../src/db/index.js';
import { runMigrations } from '../../src/db/migrate.js';
import { JobEngine } from '../../src/jobs/engine.js';
import { getJobRow, toJob } from '../../src/jobs/queue.js';
import { ProviderRegistry, type ProviderDefinition } from '../../src/providers/registry.js';
import type { SseManager } from '../../src/sse.js';
import { KeyVault } from '../../src/vault/store.js';

const migrations = fileURLToPath(new URL('../../drizzle', import.meta.url));

export interface Harness {
  engine: JobEngine;
  db: Db;
  assets: AssetStore;
  vault: KeyVault;
  root: string;
  events: { event: string; data: Job }[];
  advance: (ms: number) => void;
  cleanup: () => Promise<void>;
}

export interface HarnessOptions {
  defs?: ProviderDefinition[];
  concurrency?: Record<string, number>;
  maxAttempts?: number;
  backoffBaseMs?: number;
  latencyMs?: number;
  failRun?: MockFailure;
  failSubmit?: MockFailure;
  now?: () => number;
}

let harness: Harness | undefined;

export function localDefinition(
  now: () => number,
  latencyMs: number,
  failRun?: MockFailure,
  failSubmit?: MockFailure,
): ProviderDefinition {
  const models = [
    { id: 'sd-1.5', name: 'Stable Diffusion 1.5', capability: 'text-to-image' as const },
  ];
  return {
    id: 'mock-local',
    displayName: 'Test Local',
    kind: 'local',
    requiresKey: false,
    capabilities: ['text-to-image'],
    models,
    create: () =>
      new MockProvider({
        id: 'mock-local',
        kind: 'local',
        latencyMs,
        now,
        failRun,
        failSubmit,
        capabilities: ['text-to-image'],
        models,
      }),
  };
}

export async function makeHarness(options: HarnessOptions = {}): Promise<Harness> {
  let current = 0;
  const now = options.now ?? (() => current);
  const { db, client } = openDb(':memory:');
  await runMigrations(db, migrations);
  const dir = mkdtempSync(join(tmpdir(), 'minkai-engine-'));
  const assets = new AssetStore(dir, db);
  const vault = new KeyVault(db, randomBytes(32));
  const events: { event: string; data: Job }[] = [];
  const sse = {
    broadcast: (event: string, data: unknown) => {
      events.push({ event, data: data as Job });
      return { id: events.length, event, data };
    },
  } as unknown as SseManager;
  const registry = new ProviderRegistry(
    options.defs ?? [
      localDefinition(now, options.latencyMs ?? 100, options.failRun, options.failSubmit),
    ],
  );
  const engine = new JobEngine({
    db,
    registry,
    vault,
    assets,
    sse,
    now,
    concurrency: options.concurrency ?? { 'mock-local': 1 },
    maxAttempts: options.maxAttempts ?? 3,
    backoffBaseMs: options.backoffBaseMs ?? 500,
    tickMs: 10,
  });
  harness = {
    engine,
    db,
    assets,
    vault,
    root: dir,
    events,
    advance: (ms) => {
      current += ms;
    },
    cleanup: async () => {
      engine.stop();
      client.close();
      rmSync(dir, { recursive: true, force: true });
    },
  };
  return harness;
}

export async function cleanupHarness(): Promise<void> {
  await harness?.cleanup();
  harness = undefined;
}

export function body(overrides: Partial<CreateJobBody> = {}): CreateJobBody {
  return {
    providerId: 'mock-local',
    modelId: 'sd-1.5',
    capability: 'text-to-image',
    prompt: 'a quiet harbor',
    params: { width: 64, height: 64, steps: 4, guidance: 7 },
    inputs: [],
    ...overrides,
  };
}

export async function status(db: Db, id: string): Promise<Job> {
  const row = await getJobRow(db, id);
  if (!row) throw new Error('job missing');
  return toJob(row);
}
