import { afterEach, describe, expect, it } from 'vitest';
import type { SseManager } from '../src/sse.js';
import { createTestApp, type TestContext } from './helpers.js';

let ctx: TestContext | undefined;
let baseUrl = '';

afterEach(async () => {
  await ctx?.cleanup();
  ctx = undefined;
});

async function start(): Promise<TestContext> {
  ctx = await createTestApp();
  baseUrl = await ctx.app.listen({ host: '127.0.0.1', port: 0 });
  return ctx;
}

async function waitForClient(sse: SseManager, timeoutMs = 3000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (sse.clientCount === 0) {
    if (Date.now() > deadline) throw new Error('SSE client did not connect in time');
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
}

interface CollectOptions {
  lastEventId?: string;
  until: (text: string) => boolean;
  timeoutMs?: number;
}

async function collectEvents(url: string, options: CollectOptions): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? 5000);
  const headers: Record<string, string> = {};
  if (options.lastEventId !== undefined) headers['last-event-id'] = options.lastEventId;
  let text = '';
  try {
    const res = await fetch(url, { headers, signal: controller.signal });
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/event-stream');
    if (!res.body) throw new Error('SSE response has no body');
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    while (!options.until(text)) {
      const { done, value } = await reader.read();
      if (done) break;
      text += decoder.decode(value, { stream: true });
    }
  } catch (error) {
    if (!(error instanceof Error && error.name === 'AbortError')) throw error;
  } finally {
    clearTimeout(timer);
    controller.abort();
  }
  return text;
}

describe('SSE', () => {
  it('sends heartbeats', async () => {
    await start();
    const text = await collectEvents(`${baseUrl}/api/events`, {
      until: (t) => t.includes(': hb'),
      timeoutMs: 3000,
    });
    expect(text).toContain(': hb');
  });

  it('delivers broadcast events with ids', async () => {
    const c = await start();
    const received = collectEvents(`${baseUrl}/api/events`, {
      until: (t) => t.includes('event: ping'),
    });
    await waitForClient(c.sse);
    c.sse.broadcast('ping', { hello: 'world' });
    const text = await received;
    expect(text).toMatch(/id: \d+/);
    expect(text).toContain('event: ping');
    expect(text).toContain('data: {"hello":"world"}');
  });

  it('replays only events after Last-Event-ID on reconnect', async () => {
    const c = await start();
    const first = c.sse.broadcast('first', { n: 1 });
    c.sse.broadcast('second', { n: 2 });
    const text = await collectEvents(`${baseUrl}/api/events`, {
      lastEventId: String(first.id),
      until: (t) => t.includes('event: second'),
    });
    expect(text).toContain('event: second');
    expect(text).not.toContain('event: first');
  });

  it('replays a canvas-run-complete payload after a reconnect', async () => {
    const c = await start();
    const node = c.sse.broadcast('canvas-node', { runId: 'r1', nodeId: 'm', status: 'succeeded' });
    c.sse.broadcast('canvas-run-complete', {
      runId: 'r1',
      status: 'succeeded',
      statuses: { m: 'succeeded' },
      values: { m: { assetIds: ['a1'], kind: 'image' } },
      errors: {},
    });
    const text = await collectEvents(`${baseUrl}/api/events`, {
      lastEventId: String(node.id),
      until: (t) => t.includes('event: canvas-run-complete'),
    });
    expect(text).toContain('event: canvas-run-complete');
    expect(text).toContain('"runId":"r1"');
    expect(text).toContain('"status":"succeeded"');
  });
});
