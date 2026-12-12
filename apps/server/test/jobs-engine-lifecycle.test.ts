import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { MockProvider } from '@minkai/providers';
import { AppError } from '../src/errors.js';
import { listJobRows } from '../src/jobs/queue.js';
import type { ProviderDefinition } from '../src/providers/registry.js';
import { body, cleanupHarness, makeHarness, status } from './fixtures/engine-harness.js';

afterEach(cleanupHarness);

describe('JobEngine cancel and recovery', () => {
  it('cancels a running job mid-flight', async () => {
    const h = await makeHarness({ latencyMs: 100 });
    const job = await h.engine.createJob(body());
    await h.engine.tick();
    expect((await status(h.db, job.id)).status).toBe('running');
    const canceled = await h.engine.cancelJob(job.id);
    expect(canceled.status).toBe('canceled');
    h.advance(200);
    await h.engine.tick();
    expect((await status(h.db, job.id)).status).toBe('canceled');
    expect(await h.assets.listByJob(job.id)).toHaveLength(0);
  });

  it('cancels a queued job before it starts', async () => {
    const h = await makeHarness({ concurrency: { 'mock-local': 0 } });
    const job = await h.engine.createJob(body());
    await h.engine.tick();
    expect((await status(h.db, job.id)).status).toBe('queued');
    expect((await h.engine.cancelJob(job.id)).status).toBe('canceled');
  });

  it('does not duplicate an asset when completion fails after the asset insert', async () => {
    const h = await makeHarness({ latencyMs: 100 });
    const job = await h.engine.createJob(body());
    const insert = h.assets.insert.bind(h.assets);
    let failAfterInsert = true;
    h.assets.insert = async (...args) => {
      await insert(...args);
      if (failAfterInsert) {
        failAfterInsert = false;
        throw new Error('simulated crash after asset insert');
      }
    };

    await h.engine.tick();
    h.advance(100);
    await h.engine.tick();
    expect((await status(h.db, job.id)).status).toBe('queued');
    expect(await h.assets.listByJob(job.id)).toHaveLength(0);

    h.advance(500);
    await h.engine.tick();
    h.advance(100);
    await h.engine.tick();
    expect(await status(h.db, job.id)).toMatchObject({ status: 'succeeded', error: null });
    expect(await h.assets.listByJob(job.id)).toHaveLength(1);
  });

  it('re-queues a running job after a crash and completes it exactly once', async () => {
    const h = await makeHarness({ latencyMs: 100 });
    const job = await h.engine.createJob(body());
    await h.engine.tick();
    expect((await status(h.db, job.id)).status).toBe('running');
    h.engine.stop();

    // A fresh engine over the same DB simulates a restart after a kill.
    const recovered = await h.engine.recover();
    expect(recovered).toBe(1);
    const afterRecovery = await status(h.db, job.id);
    expect(afterRecovery.status).toBe('queued');
    await h.engine.tick();
    h.advance(100);
    await h.engine.tick();
    expect((await status(h.db, job.id)).status).toBe('succeeded');
    expect(await listJobRows(h.db)).toHaveLength(1);
    expect(await h.assets.listByJob(job.id)).toHaveLength(1);
  });
});

describe('JobEngine validation and dedupe', () => {
  it('dedupes identical generations at the asset store', async () => {
    const h = await makeHarness({ latencyMs: 10, concurrency: { 'mock-local': 2 } });
    const a = await h.engine.createJob(body({ seed: 42 }));
    const b = await h.engine.createJob(body({ seed: 42 }));
    await h.engine.tick();
    h.advance(20);
    await h.engine.tick();
    expect((await status(h.db, a.id)).status).toBe('succeeded');
    expect((await status(h.db, b.id)).status).toBe('succeeded');
    const all = await h.assets.listAll();
    expect(all).toHaveLength(2);
    expect(all[0]?.path).toBe(all[1]?.path);
    const files = readdirSync(join(h.root, 'assets'), { recursive: true }).map(String);
    expect(files.filter((file) => file.endsWith('.png'))).toHaveLength(1);
  });

  it('fails with auth when a required key is missing', async () => {
    const def: ProviderDefinition = {
      id: 'mock-hosted',
      displayName: 'Test Hosted',
      kind: 'hosted',
      requiresKey: true,
      capabilities: ['text-to-image'],
      models: [{ id: 'mock-image', name: 'Mock Image', capability: 'text-to-image' }],
      create: () =>
        new MockProvider({ id: 'mock-hosted', kind: 'hosted', requireKey: true, latencyMs: 10 }),
    };
    const h = await makeHarness({ defs: [def], concurrency: { 'mock-hosted': 1 } });
    const job = await h.engine.createJob(
      body({ providerId: 'mock-hosted', modelId: 'mock-image', params: {} }),
    );
    await h.engine.tick();
    const failed = await status(h.db, job.id);
    expect(failed.status).toBe('failed');
    expect(failed.error).toContain('No API key configured');
  });

  it('rejects unknown providers, unserved models, and invalid params', async () => {
    const h = await makeHarness();
    await expect(h.engine.createJob(body({ providerId: 'nope' }))).rejects.toMatchObject({
      code: 'UNKNOWN_PROVIDER',
    });
    await expect(h.engine.createJob(body({ modelId: 'not-served' }))).rejects.toMatchObject({
      code: 'MODEL_NOT_SERVED',
    });
    await expect(
      h.engine.createJob(body({ params: { width: 4, height: 64, steps: 4, guidance: 7 } })),
    ).rejects.toThrow();
  });

  it('cancel of an unknown job throws', async () => {
    const h = await makeHarness();
    await expect(h.engine.cancelJob('missing')).rejects.toSatisfy(
      (error: unknown) => error instanceof AppError && error.code === 'JOB_NOT_FOUND',
    );
  });
});
