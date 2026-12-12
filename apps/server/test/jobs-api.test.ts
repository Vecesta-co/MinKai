import { afterEach, describe, expect, it } from 'vitest';
import { apiErrorSchema, jobSchema } from '@minkai/shared';
import {
  authHeaders,
  fastRegistry,
  hostHeader,
  jobBody,
  waitForJob,
} from './fixtures/api-helpers.js';
import { createTestApp, type TestContext } from './helpers.js';

let ctx: TestContext | undefined;

afterEach(async () => {
  await ctx?.cleanup();
  ctx = undefined;
});

describe('POST /api/jobs', () => {
  it('creates a job and runs it to success through the engine', async () => {
    ctx = await createTestApp({}, undefined, fastRegistry());
    const res = await ctx.app.inject({
      method: 'POST',
      url: '/api/jobs',
      headers: authHeaders(ctx),
      payload: jobBody(),
    });
    expect(res.statusCode).toBe(201);
    const job = jobSchema.parse(res.json());
    expect(job.status).toBe('queued');
    expect(job.providerId).toBe('mock-local');
    expect(job.attempts).toBe(0);
    const done = await waitForJob(ctx, job.id);
    expect(done.status).toBe('succeeded');
    expect(done.progress).toBe(1);
    expect(done.attempts).toBe(1);
  });

  it('rejects unknown providers, unserved models, and invalid params', async () => {
    ctx = await createTestApp({}, undefined, fastRegistry());
    const unknown = await ctx.app.inject({
      method: 'POST',
      url: '/api/jobs',
      headers: authHeaders(ctx),
      payload: jobBody({ providerId: 'nope' }),
    });
    expect(unknown.statusCode).toBe(404);
    expect(apiErrorSchema.parse(unknown.json()).error.code).toBe('UNKNOWN_PROVIDER');

    const unserved = await ctx.app.inject({
      method: 'POST',
      url: '/api/jobs',
      headers: authHeaders(ctx),
      payload: jobBody({ modelId: 'not-served' }),
    });
    expect(unserved.statusCode).toBe(400);
    expect(apiErrorSchema.parse(unserved.json()).error.code).toBe('MODEL_NOT_SERVED');

    const badParams = await ctx.app.inject({
      method: 'POST',
      url: '/api/jobs',
      headers: authHeaders(ctx),
      payload: jobBody({ params: { width: 4, height: 64, steps: 4, guidance: 7 } }),
    });
    expect(badParams.statusCode).toBe(400);
  });

  it('requires a session token', async () => {
    ctx = await createTestApp({}, undefined, fastRegistry());
    const res = await ctx.app.inject({
      method: 'POST',
      url: '/api/jobs',
      headers: hostHeader,
      payload: jobBody(),
    });
    expect(res.statusCode).toBe(401);
  });
});

describe('GET /api/jobs', () => {
  it('lists jobs and filters by status', async () => {
    ctx = await createTestApp({}, undefined, fastRegistry());
    const created = await ctx.app.inject({
      method: 'POST',
      url: '/api/jobs',
      headers: authHeaders(ctx),
      payload: jobBody(),
    });
    await waitForJob(ctx, jobSchema.parse(created.json()).id);

    const list = await ctx.app.inject({ method: 'GET', url: '/api/jobs', headers: hostHeader });
    expect(list.statusCode).toBe(200);
    expect(list.json().map((j: unknown) => jobSchema.parse(j))).toHaveLength(1);

    const succeeded = await ctx.app.inject({
      method: 'GET',
      url: '/api/jobs?status=succeeded',
      headers: hostHeader,
    });
    expect(succeeded.json()).toHaveLength(1);
    const failed = await ctx.app.inject({
      method: 'GET',
      url: '/api/jobs?status=failed',
      headers: hostHeader,
    });
    expect(failed.json()).toHaveLength(0);
  });

  it('gets one job and 404s on an unknown id', async () => {
    ctx = await createTestApp({}, undefined, fastRegistry());
    const created = await ctx.app.inject({
      method: 'POST',
      url: '/api/jobs',
      headers: authHeaders(ctx),
      payload: jobBody(),
    });
    const job = jobSchema.parse(created.json());
    const got = await ctx.app.inject({
      method: 'GET',
      url: `/api/jobs/${job.id}`,
      headers: hostHeader,
    });
    expect(jobSchema.parse(got.json()).id).toBe(job.id);
    const missing = await ctx.app.inject({
      method: 'GET',
      url: '/api/jobs/missing',
      headers: hostHeader,
    });
    expect(missing.statusCode).toBe(404);
    expect(apiErrorSchema.parse(missing.json()).error.code).toBe('JOB_NOT_FOUND');
  });
});

describe('POST /api/jobs/:id/cancel', () => {
  it('cancels a job and 404s on an unknown id', async () => {
    ctx = await createTestApp({}, undefined, fastRegistry(5000));
    const created = await ctx.app.inject({
      method: 'POST',
      url: '/api/jobs',
      headers: authHeaders(ctx),
      payload: jobBody(),
    });
    const job = jobSchema.parse(created.json());
    const canceled = await ctx.app.inject({
      method: 'POST',
      url: `/api/jobs/${job.id}/cancel`,
      headers: authHeaders(ctx),
    });
    expect(canceled.statusCode).toBe(200);
    expect(jobSchema.parse(canceled.json()).status).toBe('canceled');

    const missing = await ctx.app.inject({
      method: 'POST',
      url: '/api/jobs/missing/cancel',
      headers: authHeaders(ctx),
    });
    expect(missing.statusCode).toBe(404);
    expect(apiErrorSchema.parse(missing.json()).error.code).toBe('JOB_NOT_FOUND');
  });
});
