import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { createProjectBodySchema, projectSchema, type Project } from '@minkai/shared';
import type { Db } from '../db/index.js';
import { projects } from '../db/schema.js';

export function registerProjectRoutes(app: FastifyInstance, db: Db): void {
  app.post('/api/projects', async (request, reply) => {
    const body = createProjectBodySchema.parse(request.body);
    const now = new Date().toISOString();
    const project: Project = {
      id: randomUUID(),
      name: body.name,
      createdAt: now,
      updatedAt: now,
    };
    await db.insert(projects).values(project);
    return reply.status(201).send(projectSchema.parse(project));
  });
}
