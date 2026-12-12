import type { FastifyInstance } from 'fastify';
import {
  appIdParamsSchema,
  appImportBodySchema,
  appListQuerySchema,
  appRunBodySchema,
  appRunCancelResultSchema,
  appRunParamsSchema,
  appRunStatusSchema,
} from '@minkai/shared';
import type { AppService } from '../apps/service.js';
import { AppError } from '../errors.js';

export function registerAppRoutes(app: FastifyInstance, service: AppService): void {
  app.get('/api/apps', async (request) => service.list(appListQuerySchema.parse(request.query)));

  app.post('/api/apps/preview', async (request) => service.preview(request.body));

  app.post('/api/apps', async (request, reply) => {
    const record = await service.create(request.body, 'published');
    return reply.status(201).send(record);
  });

  app.post('/api/apps/import/preview', async (request) => {
    const { content } = appImportBodySchema.parse(request.body);
    return service.previewImport(content);
  });

  app.post('/api/apps/import', async (request, reply) => {
    const { content } = appImportBodySchema.parse(request.body);
    const record = await service.import(content);
    return reply.status(201).send(record);
  });

  app.get('/api/apps/:id', async (request) => {
    const { id } = appIdParamsSchema.parse(request.params);
    return service.get(id);
  });

  app.delete('/api/apps/:id', async (request, reply) => {
    const { id } = appIdParamsSchema.parse(request.params);
    await service.remove(id);
    return reply.status(204).send();
  });

  app.post('/api/apps/:id/run', async (request, reply) => {
    const { id } = appIdParamsSchema.parse(request.params);
    const { values, projectId } = appRunBodySchema.parse(request.body);
    const accepted = await service.startRun(id, values, projectId);
    return reply.status(202).send(accepted);
  });

  app.get('/api/apps/:id/runs/:runId', async (request) => {
    const { id, runId } = appRunParamsSchema.parse(request.params);
    const status = service.getRun(runId);
    if (!status || status.appId !== id)
      throw new AppError(404, 'RUN_NOT_FOUND', `Unknown run: ${runId}`);
    return appRunStatusSchema.parse(status);
  });

  app.post('/api/apps/:id/runs/:runId/cancel', async (request) => {
    const { id, runId } = appRunParamsSchema.parse(request.params);
    const status = service.getRun(runId);
    if (!status || status.appId !== id)
      throw new AppError(404, 'RUN_NOT_FOUND', `Unknown run: ${runId}`);
    if (!service.cancel(runId))
      throw new AppError(409, 'RUN_NOT_ACTIVE', 'This run has already finished.');
    return appRunCancelResultSchema.parse({ canceled: true });
  });
}
