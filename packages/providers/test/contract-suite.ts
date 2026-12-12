import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { getGlobalDispatcher, MockAgent, setGlobalDispatcher, type Dispatcher } from 'undici';
import { synthesizePng } from '../src/png.js';
import type { GenerationRequest, Provider } from '../src/types.js';

export interface PollIntercept {
  path: string;
  method?: string;
  body: unknown;
}

export interface ContractSpec {
  name: string;
  create: (options: { timeoutMs?: number }) => Provider;
  request: GenerationRequest;
  origin: string;
  submitPath: string;
  submitMethod: string;
  submitBody: Record<string, unknown>;
  jobId: string;
  pollIntercepts: PollIntercept[];
  assetOrigin: string;
  assetPath: string;
  cancelPath: string;
  cancelMethod: string;
}

const PNG_BYTES = synthesizePng({ width: 8, height: 8, seed: 7, prompt: 'contract' });

// The shared suite every hosted adapter must pass against mocked HTTP. undici's
// MockAgent replaces the global dispatcher (the same symbol Node's fetch reads),
// so no real network is possible: disableNetConnect throws on any unmocked call.
export function runContractSuite(spec: ContractSpec): void {
  describe(`${spec.name} contract`, () => {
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

    const interceptSubmit = (status: number, body: unknown, delayMs?: number) => {
      const scope = agent
        .get(spec.origin)
        .intercept({ path: spec.submitPath, method: spec.submitMethod })
        .reply(status, body as object);
      if (delayMs !== undefined) scope.delay(delayMs);
      return scope;
    };

    it('success: submit, poll, and download real asset bytes', async () => {
      interceptSubmit(200, spec.submitBody);
      for (const poll of spec.pollIntercepts) {
        agent
          .get(spec.origin)
          .intercept({ path: poll.path, method: poll.method ?? 'GET' })
          .reply(200, poll.body as object);
      }
      agent
        .get(spec.assetOrigin)
        .intercept({ path: spec.assetPath, method: 'GET' })
        .reply(200, Buffer.from(PNG_BYTES), { headers: { 'content-type': 'image/png' } });

      const provider = spec.create({});
      const ref = await provider.submit(spec.request);
      expect(ref.jobId).toBe(spec.jobId);
      const polled = await provider.poll(ref);
      expect(polled.status).toBe('succeeded');
      if (polled.status === 'succeeded') {
        expect(polled.result.assets.length).toBeGreaterThan(0);
        expect(polled.result.assets[0]?.data.byteLength).toBe(PNG_BYTES.byteLength);
      }
      agent.assertNoPendingInterceptors();
    });

    it('auth failure (401) maps to a non-retryable auth error', async () => {
      interceptSubmit(401, { message: 'invalid key' });
      await expect(spec.create({}).submit(spec.request)).rejects.toMatchObject({
        code: 'auth',
        retryable: false,
      });
    });

    it('rate limit (429) maps to a retryable rate-limit error', async () => {
      interceptSubmit(429, { message: 'slow down' });
      await expect(spec.create({}).submit(spec.request)).rejects.toMatchObject({
        code: 'rate-limit',
        retryable: true,
      });
    });

    it('malformed JSON maps to provider-down', async () => {
      interceptSubmit(200, 'this is not json{{{');
      await expect(spec.create({}).submit(spec.request)).rejects.toMatchObject({
        code: 'provider-down',
      });
    });

    it('a slow provider maps to timeout', async () => {
      interceptSubmit(200, spec.submitBody, 300);
      await expect(spec.create({ timeoutMs: 40 }).submit(spec.request)).rejects.toMatchObject({
        code: 'timeout',
      });
    });

    it('cancel resolves against the provider cancel endpoint', async () => {
      interceptSubmit(200, spec.submitBody);
      const provider = spec.create({});
      const ref = await provider.submit(spec.request);
      agent
        .get(spec.origin)
        .intercept({ path: spec.cancelPath, method: spec.cancelMethod })
        .reply(204, '');
      await provider.cancel(ref);
      agent.assertNoPendingInterceptors();
    });
  });
}
