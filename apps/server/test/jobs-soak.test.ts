import { execFile, spawn, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';

const execFileAsync = promisify(execFile);
const serverRoot = fileURLToPath(new URL('..', import.meta.url));
const worker = join(serverRoot, 'test', 'fixtures', 'jobs-soak-worker.ts');
const seedSchema = z.object({ ids: z.array(z.string()) });
const drainSchema = z.object({
  recovered: z.number().int().nonnegative(),
  jobs: z.array(z.object({ id: z.string(), status: z.string() })),
  assetJobIds: z.array(z.string().nullable()),
});
const inspectSchema = z.object({
  statuses: z.array(z.string()),
  running: z.number().int().nonnegative(),
  assets: z.number().int().nonnegative(),
});

function workerArgs(
  mode: 'seed' | 'run' | 'drain' | 'inspect',
  dataDir: string,
  marker?: string,
): string[] {
  return ['--import', 'tsx', worker, mode, dataDir, ...(marker ? [marker] : [])];
}

async function runWorker(
  mode: 'seed' | 'drain' | 'inspect',
  dataDir: string,
): Promise<
  | { ids: string[] }
  | { recovered: number; jobs: { id: string; status: string }[]; assetJobIds: (string | null)[] }
  | { statuses: string[]; running: number; assets: number }
> {
  const { stdout } = await execFileAsync(process.execPath, workerArgs(mode, dataDir), {
    cwd: serverRoot,
    env: { ...process.env, LOG_LEVEL: 'silent' },
    encoding: 'utf8',
    windowsHide: true,
    timeout: 120_000,
    maxBuffer: 10 * 1024 * 1024,
  });
  if (mode === 'seed') return seedSchema.parse(JSON.parse(stdout));
  return mode === 'drain'
    ? drainSchema.parse(JSON.parse(stdout))
    : inspectSchema.parse(JSON.parse(stdout));
}

function startCrashWorker(
  dataDir: string,
  marker: string,
): { child: ChildProcess; stderr: () => string } {
  const child = spawn(process.execPath, workerArgs('run', dataDir, marker), {
    cwd: serverRoot,
    env: { ...process.env, LOG_LEVEL: 'silent' },
    stdio: ['ignore', 'ignore', 'pipe'],
    windowsHide: true,
  });
  let output = '';
  child.stderr?.on('data', (chunk: Buffer | string) => {
    output = `${output}${String(chunk)}`.slice(-16 * 1024);
  });
  return { child, stderr: () => output };
}

async function waitForMarker(
  child: ChildProcess,
  marker: string,
  stderr: () => string,
): Promise<void> {
  const deadline = Date.now() + 30_000;
  while (Date.now() < deadline) {
    if (existsSync(marker)) return;
    if (child.exitCode !== null || child.signalCode !== null) {
      throw new Error(`Soak worker exited before the crash window: ${stderr()}`);
    }
    await delay(20);
  }
  throw new Error(`Soak worker did not reach the crash window: ${stderr()}`);
}

async function killChild(child: ChildProcess): Promise<void> {
  if (child.exitCode !== null || child.signalCode !== null) return;
  const exited = once(child, 'exit');
  if (!child.kill('SIGKILL') && child.exitCode === null && child.signalCode === null) {
    throw new Error('Soak worker could not be killed.');
  }
  await exited;
}

async function inspect(dataDir: string): Promise<{
  statuses: string[];
  running: number;
  assets: number;
}> {
  const report = await runWorker('inspect', dataDir);
  if (!('statuses' in report)) throw new Error('Inspect worker returned an invalid report.');
  return report;
}

describe('JobEngine file-backed soak', () => {
  it('recovers 500 jobs after SIGKILL inside the completion transaction without loss or duplicates', async () => {
    const dataDir = mkdtempSync(join(tmpdir(), 'minkai-soak-'));
    const marker = join(dataDir, 'completion-inserted');
    let crash: ReturnType<typeof startCrashWorker> | undefined;
    try {
      const seeded = await runWorker('seed', dataDir);
      if (!('ids' in seeded)) throw new Error('Seed worker returned an invalid report.');
      expect(seeded.ids).toHaveLength(500);
      expect(new Set(seeded.ids).size).toBe(500);
      expect(await inspect(dataDir)).toEqual({
        statuses: Array(500).fill('queued'),
        running: 0,
        assets: 0,
      });

      crash = startCrashWorker(dataDir, marker);
      await waitForMarker(crash.child, marker, crash.stderr);
      await killChild(crash.child);
      expect(crash.child.signalCode).toBe('SIGKILL');
      const afterCrash = await inspect(dataDir);
      expect(afterCrash.statuses).toHaveLength(500);
      expect(afterCrash.running).toBeGreaterThan(0);
      expect(afterCrash.assets).toBe(0);

      const drained = await runWorker('drain', dataDir);
      if (!('recovered' in drained)) throw new Error('Drain worker returned an invalid report.');
      expect(drained.recovered).toBeGreaterThan(0);
      expect(drained.jobs).toHaveLength(500);
      expect(drained.jobs.every((job) => job.status === 'succeeded')).toBe(true);
      expect(drained.jobs.map((job) => job.id).sort()).toEqual([...seeded.ids].sort());
      expect(drained.assetJobIds).toHaveLength(500);
      expect(drained.assetJobIds.every((id) => id !== null)).toBe(true);
      expect([...new Set(drained.assetJobIds)].sort()).toEqual([...seeded.ids].sort());
    } finally {
      if (crash) await killChild(crash.child);
      rmSync(dataDir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
    }
  }, 150_000);
});
