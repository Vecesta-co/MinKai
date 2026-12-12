import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { CATALOG } from '@minkai/catalog';
import { modelInfoSchema, type ModelInfo } from '@minkai/shared';

export function registerModelRoutes(app: FastifyInstance): void {
  app.get('/api/models', async () => {
    const models: ModelInfo[] = CATALOG.map((model) => ({
      id: model.id,
      name: model.name,
      provider: model.provider,
      capabilities: model.capabilities,
      // JSON Schema is a string-keyed object; the cast narrows zod's schema type.
      params: z.toJSONSchema(model.paramsSchema) as Record<string, unknown>,
      defaults: model.defaults,
      requirement: model.requirement ?? null,
    }));
    return models.map((model) => modelInfoSchema.parse(model));
  });
}
