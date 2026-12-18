import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { getGlobalDispatcher, MockAgent, setGlobalDispatcher, type Dispatcher } from 'undici';
import { OpenAICompatibleClient, OpenAICompatibleProvider } from '../src/llm/openai-compatible.js';
import type { GenerationRequest } from '../src/types.js';

const ORIGIN = 'http://localhost:11434';
const BASE = `${ORIGIN}/v1`;

let agent: MockAgent;
let previous: Dispatcher;

beforeEach(() => {
  previous = getGlobalDispatcher();
  agent = new MockAgent();
  agent.disableNetConnect();
  setGlobalDispatcher(agent);
});

afterEach(async () => {
  await agent.close();
  setGlobalDispatcher(previous);
});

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

describe('OpenAICompatibleClient', () => {
  it('lists models from GET /models', async () => {
    agent
      .get(ORIGIN)
      .intercept({ path: '/v1/models', method: 'GET' })
      .reply(200, { data: [{ id: 'llama3.2' }, { id: 'qwen2.5' }] });
    const client = new OpenAICompatibleClient({ baseUrl: BASE });
    expect(await client.listModels()).toEqual(['llama3.2', 'qwen2.5']);
    agent.assertNoPendingInterceptors();
  });

  it('posts model + messages to /chat/completions and returns trimmed content', async () => {
    let sent: { model?: string; messages?: { role: string; content: string }[] } = {};
    agent
      .get(ORIGIN)
      .intercept({ path: '/v1/chat/completions', method: 'POST' })
      .reply(200, async (opts) => {
        sent = JSON.parse(await requestBodyText(opts.body)) as typeof sent;
        return completion('  a majestic red panda, cinematic lighting  ');
      });
    const client = new OpenAICompatibleClient({ baseUrl: BASE, model: 'llama3.2' });
    const text = await client.chat([
      { role: 'system', content: 'enhance' },
      { role: 'user', content: 'red panda' },
    ]);
    expect(text).toBe('a majestic red panda, cinematic lighting');
    expect(sent.model).toBe('llama3.2');
    expect(sent.messages).toEqual([
      { role: 'system', content: 'enhance' },
      { role: 'user', content: 'red panda' },
    ]);
  });

  it('sends a Bearer header when an API key is configured', async () => {
    agent
      .get(ORIGIN)
      .intercept({
        path: '/v1/models',
        method: 'GET',
        headers: { authorization: 'Bearer secret-token' },
      })
      .reply(200, { data: [] });
    const client = new OpenAICompatibleClient({ baseUrl: BASE, apiKey: 'secret-token' });
    expect(await client.listModels()).toEqual([]);
    agent.assertNoPendingInterceptors();
  });

  it('requires a model before calling the network', async () => {
    const client = new OpenAICompatibleClient({ baseUrl: BASE });
    await expect(client.chat([{ role: 'user', content: 'hi' }])).rejects.toMatchObject({
      code: 'invalid-input',
      retryable: false,
    });
  });

  it('maps 401 to auth and 429 to retryable rate-limit', async () => {
    agent
      .get(ORIGIN)
      .intercept({ path: '/v1/models', method: 'GET' })
      .reply(401, { message: 'bad key' });
    await expect(new OpenAICompatibleClient({ baseUrl: BASE }).listModels()).rejects.toMatchObject({
      code: 'auth',
      retryable: false,
    });
    agent
      .get(ORIGIN)
      .intercept({ path: '/v1/models', method: 'GET' })
      .reply(429, { message: 'slow' });
    await expect(new OpenAICompatibleClient({ baseUrl: BASE }).listModels()).rejects.toMatchObject({
      code: 'rate-limit',
      retryable: true,
    });
  });

  it('maps malformed JSON to provider-down and a slow reply to timeout', async () => {
    agent.get(ORIGIN).intercept({ path: '/v1/models', method: 'GET' }).reply(200, 'not json{{{');
    await expect(new OpenAICompatibleClient({ baseUrl: BASE }).listModels()).rejects.toMatchObject({
      code: 'provider-down',
    });
    agent
      .get(ORIGIN)
      .intercept({ path: '/v1/models', method: 'GET' })
      .reply(200, { data: [] })
      .delay(300);
    await expect(
      new OpenAICompatibleClient({ baseUrl: BASE, timeoutMs: 40 }).listModels(),
    ).rejects.toMatchObject({ code: 'timeout' });
  });
});

describe('OpenAICompatibleProvider', () => {
  const provider = () => new OpenAICompatibleProvider({ baseUrl: BASE, model: 'llama3.2' });

  it('is kind llm with the text capability', () => {
    expect(provider().kind).toBe('llm');
    expect(provider().capabilities()).toEqual(['text']);
  });

  it('enhances a prompt with the system prompt and returns the text', async () => {
    agent
      .get(ORIGIN)
      .intercept({ path: '/v1/chat/completions', method: 'POST' })
      .reply(200, completion('enhanced prompt'));
    expect(await provider().enhance('cat', 'You enhance prompts.')).toBe('enhanced prompt');
    agent.assertNoPendingInterceptors();
  });

  it('treats an empty enhancement as a retryable provider-down', async () => {
    agent
      .get(ORIGIN)
      .intercept({ path: '/v1/chat/completions', method: 'POST' })
      .reply(200, completion('   '));
    await expect(provider().enhance('cat', 'sys')).rejects.toMatchObject({
      code: 'provider-down',
      retryable: true,
    });
  });

  it('validates credentials by listing models', async () => {
    agent
      .get(ORIGIN)
      .intercept({ path: '/v1/models', method: 'GET' })
      .reply(200, { data: [{ id: 'llama3.2' }] });
    await expect(provider().validateCredentials({})).resolves.toBeUndefined();
  });

  it('lists models as text-capability provider models', async () => {
    agent
      .get(ORIGIN)
      .intercept({ path: '/v1/models', method: 'GET' })
      .reply(200, { data: [{ id: 'llama3.2' }] });
    expect(await provider().listModels()).toEqual([
      { id: 'llama3.2', name: 'llama3.2', capability: 'text' },
    ]);
  });

  it('does not support generation jobs', async () => {
    const generation: GenerationRequest = {
      capability: 'text',
      modelId: 'llama3.2',
      prompt: 'x',
      params: {},
      inputs: [],
    };
    await expect(provider().submit(generation)).rejects.toMatchObject({ code: 'unsupported' });
    await expect(
      provider().poll({ providerId: 'openai-compatible', jobId: 'j' }),
    ).rejects.toMatchObject({ code: 'unsupported' });
    await expect(
      provider().cancel({ providerId: 'openai-compatible', jobId: 'j' }),
    ).rejects.toMatchObject({ code: 'unsupported' });
  });
});
