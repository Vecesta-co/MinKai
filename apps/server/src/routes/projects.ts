import type { FastifyInstance } from 'fastify';
import {
  createProjectSchema,
  exportEnvelopeSchema,
  projectIdParamsSchema,
  updateProjectSchema,
} from '@minkai/shared';
import type { Db } from '../db/index.js';
import { ProjectService } from '../projects/service.js';
import { ProjectStore } from '../projects/store.js';

export function registerProjectRoutes(app: FastifyInstance, db: Db): void {
  const service = new ProjectService(new ProjectStore(db));

  app.get('/api/projects', async () => service.list());

  app.post('/api/projects', async (request, reply) => {
    const project = await service.create(createProjectSchema.parse(request.body));
    return reply.status(201).send(project);
  });

  app.post('/api/projects/import', async (request, reply) => {
    const envelope = exportEnvelopeSchema.parse(request.body);
    const project = await service.import(envelope);
    return reply.status(201).send(project);
  });

  app.get('/api/projects/:id', async (request) => {
    const { id } = projectIdParamsSchema.parse(request.params);
    return service.get(id);
  });

  app.put('/api/projects/:id', async (request) => {
    const { id } = projectIdParamsSchema.parse(request.params);
    return service.update(id, updateProjectSchema.parse(request.body));
  });

  app.delete('/api/projects/:id', async (request, reply) => {
    const { id } = projectIdParamsSchema.parse(request.params);
    await service.remove(id);
    return reply.status(204).send();
  });

  app.post('/api/projects/:id/duplicate', async (request, reply) => {
    const { id } = projectIdParamsSchema.parse(request.params);
    const project = await service.duplicate(id);
    return reply.status(201).send(project);
  });

  app.get('/api/projects/:id/export', async (request) => {
    const { id } = projectIdParamsSchema.parse(request.params);
    return service.export(id);
  });
}
