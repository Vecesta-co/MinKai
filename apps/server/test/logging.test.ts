import { afterEach, describe, expect, it } from 'vitest';
import { createTestApp, type TestContext } from './helpers.js';

let ctx: TestContext | undefined;

afterEach(async () => {
  await ctx?.cleanup();
  ctx = undefined;
});

describe('log redaction', () => {
  it('never logs the session token, authorization header, or key-like body values', async () => {
    ctx = await createTestApp();
    const bearerSecret = 'super-secret-bearer-value';
    const bodySecret = 'sk-should-not-appear';

    await ctx.app.inject({
      method: 'POST',
      url: '/api/projects',
      headers: {
        host: '127.0.0.1:8787',
        'x-session-token': ctx.sessionToken,
        authorization: `Bearer ${bearerSecret}`,
      },
      payload: { name: 'log check', apiKey: bodySecret },
    });
    await ctx.app.inject({
      method: 'GET',
      url: '/api/bootstrap',
      headers: { host: '127.0.0.1:8787' },
    });

    // Fastify's default serializer never logs headers or bodies; probe the
    // redaction paths directly to prove the censor is active.
    ctx.app.log.info(
      { token: 'probe-token-secret', apiKey: 'probe-key-secret' },
      'redaction probe',
    );

    const logs = ctx.logLines.join('');
    expect(logs.length).toBeGreaterThan(0);
    expect(logs).not.toContain(ctx.sessionToken);
    expect(logs).not.toContain(bearerSecret);
    expect(logs).not.toContain(bodySecret);
    expect(logs).not.toContain('probe-token-secret');
    expect(logs).not.toContain('probe-key-secret');
    expect(logs).toContain('[redacted]');
  });
});
