import type { CanvasGraph } from '@minkai/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiClientError } from '../src/lib/api-http';
import { createCanvasRunApiClient } from '../src/lib/api-canvas';

interface Call {
  url: string;
  method: string;
  body: Record<string, unknown>;
  headers: Record<string, string>;
}

const GRAPH: CanvasGraph = {
  version: 2,
  nodes: [
    { id: 'prompt', type: 'prompt', position: { x: 0, y: 0 }, data: { text: 'harbor' } },
    { id: 'output', type: 'output', position: { x: 200, y: 0 }, data: {} },
  ],
  edges: [],
};

function stubFetch(
  respond: (call: Call) => Response = (call) => {
    if (call.url === '/api/canvas/run') {
      return new Response(JSON.stringify({ runId: 'run-1' }), { status: 202 });
    }
    if (call.url === '/api/canvas/cancel') {
      return new Response(JSON.stringify({ canceled: true }));
    }
    return new Response(
      JSON.stringify({
        runId: 'run-1',
        status: 'succeeded',
        statuses: { prompt: 'succeeded', output: 'succeeded' },
        values: {},
        errors: {},
      }),
    );
  },
): Call[] {
  const calls: Call[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const call: Call = {
        url: String(input),
        method: init?.method ?? 'GET',
        body:
          typeof init?.body === 'string'
            ? (JSON.parse(init.body) as Record<string, unknown>)
            : {},
        headers: (init?.headers ?? {}) as Record<string, string>,
      };
      calls.push(call);
      if (call.url === '/api/bootstrap') {
        return new Response(JSON.stringify({ token: 'test-token' }));
      }
      return respond(call);
    }),
  );
  return calls;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('canvas run API client', () => {
  it('sends the full graph without a selection and bootstraps the token once', async () => {
    const calls = stubFetch();
    const api = createCanvasRunApiClient();

    await expect(api.run({ graph: GRAPH })).resolves.toEqual({ runId: 'run-1' });
    expect(calls.filter((call) => call.url === '/api/bootstrap')).toHaveLength(1);

    const run = calls.find((call) => call.url === '/api/canvas/run');
    if (!run) throw new Error('No run request was sent');
    expect(run.method).toBe('POST');
    expect(run.headers['x-session-token']).toBe('test-token');
    expect(run.body.graph).toEqual(GRAPH);
    expect(run.body).not.toHaveProperty('selected');
  });

  it('maps selectedNodeIds to the server selected field', async () => {
    const calls = stubFetch();
    await createCanvasRunApiClient().run({
      graph: GRAPH,
      selectedNodeIds: ['prompt', 'output'],
    });
    const run = calls.find((call) => call.url === '/api/canvas/run');
    if (!run) throw new Error('No run request was sent');
    expect(run.body.selected).toEqual(['prompt', 'output']);
  });

  it('sends the run id when cancelling and validates the status result', async () => {
    const calls = stubFetch();
    const api = createCanvasRunApiClient();

    await expect(api.cancel('run-1')).resolves.toEqual({ canceled: true });
    const cancel = calls.find((call) => call.url === '/api/canvas/cancel');
    if (!cancel) throw new Error('No cancel request was sent');
    expect(cancel.body).toEqual({ runId: 'run-1' });

    const result = await api.status('run-1');
    expect(result.status).toBe('succeeded');
    expect(result.statuses.output).toBe('succeeded');
  });

  it('surfaces typed server errors from the run route', async () => {
    stubFetch(
      () =>
        new Response(
          JSON.stringify({ error: { code: 'GRAPH_CYCLE', message: 'Graph contains a cycle' } }),
          { status: 400 },
        ),
    );
    const error = await createCanvasRunApiClient()
      .run({ graph: GRAPH })
      .catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(ApiClientError);
    if (!(error instanceof ApiClientError)) throw new Error('Expected ApiClientError');
    expect(error.status).toBe(400);
    expect(error.code).toBe('GRAPH_CYCLE');
    expect(error.message).toBe('Graph contains a cycle');
  });
});
