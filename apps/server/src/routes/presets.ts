import type { FastifyInstance } from 'fastify';
import {
  createPresetBodySchema,
  presetIdParamsSchema,
  presetImportBodySchema,
  presetImportResultSchema,
  presetListQuerySchema,
  setPresetFavoriteBodySchema,
  updatePresetBodySchema,
} from '@minkai/shared';
import type { PresetService } from '../presets/service.js';

export function registerPresetRoutes(app: FastifyInstance, service: PresetService): void {
  app.get('/api/presets', async (request) =>
    service.list(presetListQuerySchema.parse(request.query)),
  );

  app.get('/api/presets/export', async (request, reply) => {
    const query = presetListQuerySchema.parse(request.query);
    return reply
      .type('application/json')
      .header('content-disposition', 'attachment; filename="minkai-presets.json"')
      .send(await service.export(query));
  });

  app.post('/api/presets', async (request, reply) => {
    const preset = await service.create(createPresetBodySchema.parse(request.body));
    return reply.status(201).send(preset);
  });

  app.post('/api/presets/import', async (request) => {
    const { content } = presetImportBodySchema.parse(request.body);
    return presetImportResultSchema.parse(await service.import(content));
  });

  app.get('/api/presets/:id', async (request) => {
    const { id } = presetIdParamsSchema.parse(request.params);
    return service.get(id);
  });

  app.patch('/api/presets/:id', async (request) => {
    const { id } = presetIdParamsSchema.parse(request.params);
    return service.update(id, updatePresetBodySchema.parse(request.body));
  });

  app.patch('/api/presets/:id/favorite', async (request) => {
    const { id } = presetIdParamsSchema.parse(request.params);
    return service.setFavorite(id, setPresetFavoriteBodySchema.parse(request.body));
  });

  app.delete('/api/presets/:id', async (request, reply) => {
    const { id } = presetIdParamsSchema.parse(request.params);
    await service.remove(id);
    return reply.status(204).send();
  });
}
