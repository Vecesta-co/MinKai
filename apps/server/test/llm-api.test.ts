import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { getGlobalDispatcher, MockAgent, setGlobalDispatcher, type Dispatcher } from 'undici';
import { apiErrorSchema, enhanceResultSchema } from '@minkai/shared';
import { createTestApp, type TestContext } from './helpers.js';

const ORIGIN = 'http://localhost:11434';
const BASE = `${ORIGIN}/v1`;
const host = { host: '127.0.0.1:8787' };

let ctx: TestContext | undefined;
let agent: MockAgent;
let previous: Dispatcher;

beforeEach(() => {
  previous = getGlobalDispatcher();
  agent = new MockAgent();
  agent.disableNetConnect();
  setGlobalDispatcher(agent);
});

afterEach(async () => {
  await ctx?.cleanup();
  ctx = undefined;
  await agent.close();
  setGlobalDispatcher(previous);
});

function auth(): Record<string, string> {
  return { ...host, 'x-session-token': ctx?.sessionToken ?? '' };
}

const completion = (content: string | null) => ({
  choices: [{ message: { role: 'assistant', content } }],
});

// Node 24's global fetch passes the mock request body as an async iterable,
// while Node 26 passes a string. Normalize both to JSON text.
async function requestBodyText(body: unknown): Promise<string> {
  if (typeof body === 'string') return body;
  if (body instanceof Uint8Array) return Buffer.from(body).toString('utf8');
  if (body !== null && typeof body === 'object' && Symbol.asyncIterator in body) {
    const chunks: Buffer[] = [];
    for await (const chunk of body as AsyncIterable<unknown>) {
      if (typeof chunk !== 'string' && !(chunk instanceof Uint8Array)) {
        throw new TypeError(
          `Unsupported request body chunk: ${Object.prototype.toString.call(chunk)}`,
        );
      }
      chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : Buffer.from(chunk));
    }
    return Buffer.concat(chunks).toString('utf8');
  }
  throw new TypeError(`Unsupported request body: ${Object.prototype.toString.call(body)}`);
}

async function configure(settings: Record<string, unknown>): Promise<void> {
  const res = await ctx?.app.inject({
    method: 'PUT',
    url: '/api/providers/openai-compatible/settings',
    headers: auth(),
    payload: settings,
  });
  expect(res?.statusCode).toBe(200);
}

async function enhance(payload: Record<string, unknown>) {
  return ctx?.app.inject({ method: 'POST', url: '/api/llm/enhance', headers: auth(), payload });
}

describe('POST /api/llm/enhance', () => {
  it('enhances an image prompt with the editable image system prompt', async () => {
    ctx = await createTestApp();
    await configure({ baseUrl: BASE, model: 'llama3.2' });
    let sent: { model?: string; messages?: { role: string; content: string }[] } = {};
    agent
      .get(ORIGIN)
      .intercept({ path: '/v1/chat/completions', method: 'POST' })
      .reply(200, async (opts) => {
        sent = JSON.parse(await requestBodyText(opts.body)) as typeof sent;
        return completion('a majestic red panda, cinematic lighting');
      });
    const res = await enhance({ prompt: 'red panda', mode: 'image' });
    expect(res?.statusCode).toBe(200);
    const result = enhanceResultSchema.parse(res?.json());
    expect(result).toEqual({
      original: 'red panda',
      enhanced: 'a majestic red panda, cinematic lighting',
      model: 'llama3.2',
    });
    expect(sent.model).toBe('llama3.2');
    expect(sent.messages?.[0]?.role).toBe('system');
    expect(sent.messages?.[0]?.content).toContain('image generation');
    expect(sent.messages?.[1]).toEqual({ role: 'user', content: 'red panda' });
    agent.assertNoPendingInterceptors();
  });

  it('uses the video system prompt for mode video', async () => {
    ctx = await createTestApp();
    await configure({ baseUrl: BASE, model: 'llama3.2' });
    let system = '';
    agent
      .get(ORIGIN)
      .intercept({ path: '/v1/chat/completions', method: 'POST' })
      .reply(200, async (opts) => {
        const body = JSON.parse(await requestBodyText(opts.body)) as {
          messages: { role: string; content: string }[];
        };
        system = body.messages[0]?.content ?? '';
        return completion('a slow dolly across a misty valley at dawn');
      });
    const res = await enhance({ prompt: 'valley', mode: 'video' });
    expect(res?.statusCode).toBe(200);
    expect(system).toContain('video generation');
    expect(enhanceResultSchema.parse(res?.json()).enhanced).toContain('dolly');
  });

  it('defaults the mode to image and rejects an empty prompt', async () => {
    ctx = await createTestApp();
    await configure({ baseUrl: BASE, model: 'llama3.2' });
    const empty = await enhance({ prompt: '' });
    expect(empty?.statusCode).toBe(400);
    expect(apiErrorSchema.parse(empty?.json()).error.code).toBe('VALIDATION_ERROR');
  });

  it('requires a configured model before calling the endpoint', async () => {
    ctx = await createTestApp();
    await configure({ baseUrl: BASE });
    const res = await enhance({ prompt: 'cat' });
    expect(res?.statusCode).toBe(400);
    expect(apiErrorSchema.parse(res?.json()).error.code).toBe('invalid-input');
  });

  it('maps an auth failure to a 400 and an empty enhancement to a 503', async () => {
    ctx = await createTestApp();
    await configure({ baseUrl: BASE, model: 'llama3.2' });
    agent
      .get(ORIGIN)
      .intercept({ path: '/v1/chat/completions', method: 'POST' })
      .reply(401, { message: 'bad key' });
    const unauthorized = await enhance({ prompt: 'cat' });
    expect(unauthorized?.statusCode).toBe(400);
    expect(apiErrorSchema.parse(unauthorized?.json()).error.code).toBe('auth');

    agent
      .get(ORIGIN)
      .intercept({ path: '/v1/chat/completions', method: 'POST' })
      .reply(200, completion('   '));
    const empty = await enhance({ prompt: 'cat' });
    expect(empty?.statusCode).toBe(503);
    expect(apiErrorSchema.parse(empty?.json()).error.code).toBe('provider-down');
  });
});
