import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { createJobBodySchema, jobListQuerySchema, jobSchema } from '@minkai/shared';
import type { Db } from '../db/index.js';
import { AppError } from '../errors.js';
import type { JobEngine } from '../jobs/engine.js';
import { getJobRow, listJobRows, toJob } from '../jobs/queue.js';

const idParams = z.object({ id: z.string().min(1) });

export function registerJobRoutes(app: FastifyInstance, engine: JobEngine, db: Db): void {
  app.post('/api/jobs', async (request, reply) => {
    const body = createJobBodySchema.parse(request.body);
    const job = await engine.createJob(body);
    return reply.status(201).send(jobSchema.parse(job));
  });

  app.get('/api/jobs', async (request) => {
    const query = jobListQuerySchema.parse(request.query);
    const rows = await listJobRows(db, query);
    return rows.map((row) => jobSchema.parse(toJob(row)));
  });

  app.get('/api/jobs/:id', async (request) => {
    const { id } = idParams.parse(request.params);
    const row = await getJobRow(db, id);
    if (!row) throw new AppError(404, 'JOB_NOT_FOUND', `Unknown job: ${id}`);
    return jobSchema.parse(toJob(row));
  });

  app.post('/api/jobs/:id/cancel', async (request) => {
    const { id } = idParams.parse(request.params);
    const job = await engine.cancelJob(id);
    return jobSchema.parse(job);
  });
}
