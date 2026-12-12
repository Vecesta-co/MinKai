import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { GraphVersionError, migrateGraph, type CanvasGraph } from '@minkai/shared';
import { CompileError, compileGraph, type ExecutionPlan } from '@minkai/workflows';
import type { CanvasRunner } from '../canvas/runner.js';
import { AppError } from '../errors.js';

const runBodySchema = z.object({
  graph: z.unknown(),
  selected: z.array(z.string().min(1)).max(1000).optional(),
  projectId: z.string().min(1).nullable().optional(),
});
const cancelBodySchema = z.object({ runId: z.string().min(1) });
const runParamsSchema = z.object({ id: z.string().min(1) });

// Compiles synchronously so a malformed graph, cycle or invalid connection is a
// 400 before any work starts; the run itself streams node events over SSE.
export function registerCanvasRoutes(app: FastifyInstance, runner: CanvasRunner): void {
  app.post('/api/canvas/run', async (request, reply) => {
    const { graph: raw, selected, projectId } = runBodySchema.parse(request.body);
    let graph: CanvasGraph;
    let plan: ExecutionPlan;
    try {
      graph = migrateGraph(raw);
      plan = compileGraph(graph);
    } catch (error) {
      if (error instanceof CompileError) {
        throw new AppError(
          400,
          error.code === 'cycle' ? 'GRAPH_CYCLE' : 'INVALID_CONNECTION',
          error.message,
        );
      }
      if (error instanceof GraphVersionError)
        throw new AppError(400, 'GRAPH_VERSION', error.message);
      throw error;
    }
    const runId = randomUUID();
    void runner.run(graph, plan, { runId, selected, projectId }).catch((error: unknown) => {
      request.log.error({ err: error }, 'canvas run failed');
    });
    return reply.status(202).send({ runId });
  });

  app.post('/api/canvas/cancel', async (request) => {
    const { runId } = cancelBodySchema.parse(request.body);
    if (!runner.cancel(runId)) throw new AppError(404, 'RUN_NOT_FOUND', `Unknown run: ${runId}`);
    return { canceled: true };
  });

  app.get('/api/canvas/runs/:id', async (request) => {
    const { id } = runParamsSchema.parse(request.params);
    const result = runner.getResult(id);
    if (!result) throw new AppError(404, 'RUN_NOT_FOUND', `Unknown run: ${id}`);
    return result;
  });
}
