import { setTimeout as realSetTimeout } from 'node:timers';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { body, cleanupHarness, makeHarness, status } from './fixtures/engine-harness.js';

afterEach(cleanupHarness);

describe('JobEngine queue and concurrency', () => {
  it('runs jobs FIFO and respects the per-provider concurrency limit', async () => {
    const h = await makeHarness({ concurrency: { 'mock-local': 1 }, latencyMs: 100 });
    const a = await h.engine.createJob(body({ prompt: 'first' }));
    h.advance(1);
    const b = await h.engine.createJob(body({ prompt: 'second' }));
    await h.engine.tick();
    expect((await status(h.db, a.id)).status).toBe('running');
    expect((await status(h.db, b.id)).status).toBe('queued');
    h.advance(100);
    await h.engine.tick();
    expect((await status(h.db, a.id)).status).toBe('succeeded');
    expect((await status(h.db, b.id)).status).toBe('running');
  });

  it('allows up to the concurrency limit to run at once', async () => {
    const h = await makeHarness({ concurrency: { 'mock-local': 2 }, latencyMs: 100 });
    const jobs = [];
    for (let i = 0; i < 3; i += 1) {
      jobs.push(await h.engine.createJob(body({ prompt: `job ${i}` })));
      h.advance(1);
    }
    await h.engine.tick();
    const statuses = await Promise.all(jobs.map((job) => status(h.db, job.id)));
    expect(statuses.filter((job) => job.status === 'running')).toHaveLength(2);
    expect(statuses.filter((job) => job.status === 'queued')).toHaveLength(1);
  });

  it('saves assets and broadcasts job events on success', async () => {
    const h = await makeHarness({ latencyMs: 50 });
    const job = await h.engine.createJob(body());
    await h.engine.tick();
    h.advance(50);
    await h.engine.tick();
    const final = await status(h.db, job.id);
    expect(final.status).toBe('succeeded');
    expect(final.progress).toBe(1);
    const saved = await h.assets.listByJob(job.id);
    expect(saved).toHaveLength(1);
    expect(saved[0]?.kind).toBe('image');
    const statuses = h.events
      .filter((event) => event.event === 'job')
      .map((event) => event.data.status);
    expect(statuses).toContain('queued');
    expect(statuses).toContain('running');
    expect(statuses).toContain('succeeded');
  });
});

describe('JobEngine retry and backoff', () => {
  it('retries retryable failures with exponential backoff, then succeeds', async () => {
    const h = await makeHarness({
      latencyMs: 100,
      failRun: { code: 'provider-down', count: 1 },
      backoffBaseMs: 500,
    });
    const job = await h.engine.createJob(body());
    await h.engine.tick();
    h.advance(100);
    await h.engine.tick();
    const retrying = await status(h.db, job.id);
    expect(retrying.status).toBe('queued');
    expect(retrying.attempts).toBe(1);
    expect(retrying.error).toContain('provider-down');

    h.advance(499);
    await h.engine.tick();
    expect((await status(h.db, job.id)).status).toBe('queued');
    h.advance(1);
    await h.engine.tick();
    expect((await status(h.db, job.id)).status).toBe('running');
    h.advance(100);
    await h.engine.tick();
    const done = await status(h.db, job.id);
    expect(done.status).toBe('succeeded');
    expect(done.attempts).toBe(2);
  });

  it('does not retry non-retryable failures', async () => {
    const h = await makeHarness({ latencyMs: 50, failRun: { code: 'invalid-input', count: 5 } });
    const job = await h.engine.createJob(body());
    await h.engine.tick();
    h.advance(50);
    await h.engine.tick();
    const failed = await status(h.db, job.id);
    expect(failed.status).toBe('failed');
    expect(failed.attempts).toBe(1);
  });

  it('gives up after maxAttempts retryable failures', async () => {
    const h = await makeHarness({
      latencyMs: 10,
      failRun: { code: 'rate-limit', count: 99 },
      maxAttempts: 2,
      backoffBaseMs: 10,
    });
    const job = await h.engine.createJob(body());
    for (let i = 0; i < 6; i += 1) {
      await h.engine.tick();
      h.advance(50);
    }
    await h.engine.tick();
    const failed = await status(h.db, job.id);
    expect(failed.status).toBe('failed');
    expect(failed.attempts).toBe(2);
  });

  it('drives the loop with real timers under fake timers', async () => {
    vi.useFakeTimers();
    try {
      const h = await makeHarness({ latencyMs: 100, now: () => Date.now(), backoffBaseMs: 500 });
      await h.engine.start();
      await h.engine.createJob(body());
      // Observe the post-commit SSE event instead of querying the single-connection
      // in-memory DB while an interval tick may still hold its transaction.
      for (let i = 0; i < 40; i += 1) {
        await vi.advanceTimersByTimeAsync(10);
        await new Promise<void>((resolve) => realSetTimeout(resolve, 10));
        if (h.events.some((event) => event.event === 'job' && event.data.status === 'succeeded'))
          break;
      }
      h.engine.stop();
      expect(
        h.events.some((event) => event.event === 'job' && event.data.status === 'succeeded'),
      ).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });
});
