import {
  appRunCancelResultSchema,
  appRunResultSchema,
  bootstrapSchema,
  graphV2Schema,
  type AppRunResult,
  type CanvasGraph,
} from '@minkai/shared';
import { z } from 'zod';
import { request } from './api-http.js';

// The server acks a canvas run with only its run id; the app-run schema differs
// because app runs also echo their app id.
const canvasRunAcceptedSchema = z.object({ runId: z.string().min(1) }).strict();
export type CanvasRunAccepted = z.infer<typeof canvasRunAcceptedSchema>;

const canvasRunRequestSchema = z
  .object({
    graph: graphV2Schema,
    selected: z.array(z.string().min(1)).max(1000).optional(),
  })
  .strict();
const canvasCancelRequestSchema = z.object({ runId: z.string().min(1) }).strict();

export interface CanvasRunInput {
  graph: CanvasGraph;
  /** The editor calls this "selected"; the run route names the field `selected`. */
  selectedNodeIds?: readonly string[];
}

export interface CanvasRunApiClient {
  run(input: CanvasRunInput): Promise<CanvasRunAccepted>;
  cancel(runId: string): Promise<z.infer<typeof appRunCancelResultSchema>>;
  status(runId: string): Promise<AppRunResult>;
}

function statusPath(runId: string): string {
  return `/api/canvas/runs/${encodeURIComponent(runId)}`;
}

// POST /api/canvas/run starts a run asynchronously and replies 202 with the id;
// GET only answers once the run has finished, so callers must tolerate a 404
// while it is still executing.
export function createCanvasRunApiClient(): CanvasRunApiClient {
  let token: string | undefined;
  async function ensureToken(): Promise<string> {
    if (token === undefined) {
      const data = await request('/api/bootstrap', bootstrapSchema);
      token = data.token;
    }
    return token;
  }

  return {
    async run(input) {
      // An empty selection is "run everything", not "run nothing"; the route
      // treats any present `selected` array (even empty) as a closure filter.
      const selected =
        input.selectedNodeIds !== undefined && input.selectedNodeIds.length > 0
          ? [...input.selectedNodeIds]
          : undefined;
      const body = canvasRunRequestSchema.parse({
        graph: input.graph,
        ...(selected === undefined ? {} : { selected }),
      });
      return request('/api/canvas/run', canvasRunAcceptedSchema, {
        method: 'POST',
        body,
        token: await ensureToken(),
      });
    },
    async cancel(runId) {
      const body = canvasCancelRequestSchema.parse({ runId });
      return request('/api/canvas/cancel', appRunCancelResultSchema, {
        method: 'POST',
        body,
        token: await ensureToken(),
      });
    },
    status(runId) {
      return request(statusPath(runId), appRunResultSchema);
    },
  };
}
