import { expect, type APIRequestContext, type APIResponse } from '@playwright/test';
import { z } from 'zod';

const acceptedSchema = z.object({ runId: z.string().min(1) });
const canvasResultSchema = z.object({
  runId: z.string().min(1),
  status: z.enum(['running', 'succeeded', 'failed', 'canceled']),
  statuses: z.record(z.string(), z.string()),
  values: z.record(z.string(), z.object({ assetIds: z.array(z.string()).optional() })),
  errors: z.record(z.string(), z.string()),
});
const jobSchema = z.object({
  id: z.string().min(1),
  status: z.enum(['queued', 'running', 'succeeded', 'failed', 'canceled']),
  input: z.record(z.string(), z.unknown()),
});
const assetSchema = z.object({ id: z.string().min(1), jobId: z.string().min(1).nullable() });

export type CanvasResult = z.infer<typeof canvasResultSchema>;
export type E2EJob = z.infer<typeof jobSchema>;

export async function jsonResponse<T>(response: APIResponse, schema: z.ZodType<T>): Promise<T> {
  expect(response.ok(), `${response.status()} ${await response.text()}`).toBe(true);
  const body: unknown = await response.json();
  return schema.parse(body);
}

export async function sessionHeaders(request: APIRequestContext): Promise<Record<string, string>> {
  const response = await request.get('/api/bootstrap');
  const { token } = await jsonResponse(response, z.object({ token: z.string().min(1) }));
  return { 'x-session-token': token };
}

export async function pollJson<T>(
  fetchResult: () => Promise<APIResponse>,
  schema: z.ZodType<T>,
  complete: (value: T) => boolean,
  timeoutMs = 30000,
): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const response = await fetchResult();
    if (response.ok()) {
      const value = schema.parse(await response.json());
      if (complete(value)) return value;
    } else {
      expect(response.status()).toBe(404);
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`Timed out after ${timeoutMs} ms waiting for the expected API state.`);
}

export async function runCanvas(request: APIRequestContext, graph: unknown): Promise<CanvasResult> {
  const headers = await sessionHeaders(request);
  const accepted = await jsonResponse(
    await request.post('/api/canvas/run', { headers, data: { graph } }),
    acceptedSchema,
  );
  return pollJson(
    () => request.get(`/api/canvas/runs/${accepted.runId}`),
    canvasResultSchema,
    (result) => result.status !== 'running',
  );
}

// The node cache is content-addressed and process-wide for the whole Playwright
// run, so two specs with identical prompts and params can serve one another
// from cache before queued/running states render. Append the spec name so the
// same fixture text never collides across files.
export function seededPrompt(text: string, spec: string): string {
  return `${text} · ${spec}`;
}

export async function jobs(request: APIRequestContext): Promise<E2EJob[]> {
  return jsonResponse(await request.get('/api/jobs?limit=200'), z.array(jobSchema));
}

export async function assetsForJob(
  request: APIRequestContext,
  jobId: string,
): Promise<{ id: string; jobId: string | null }[]> {
  return jsonResponse(
    await request.get(`/api/assets?jobId=${encodeURIComponent(jobId)}`),
    z.array(assetSchema),
  );
}
