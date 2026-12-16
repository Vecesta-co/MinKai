import { afterEach, describe, expect, it } from 'vitest';
import { apiErrorSchema, projectSchema } from '@minkai/shared';
import { isAllowedHost, tokensMatch } from '../src/security.js';
import { createTestApp, type TestContext } from './helpers.js';

let ctx: TestContext | undefined;

afterEach(async () => {
  await ctx?.cleanup();
  ctx = undefined;
});

describe('isAllowedHost', () => {
  it.each(['localhost', 'localhost:5173', '127.0.0.1:8787', '[::1]:8787', '::1'])(
    'allows %s',
    (host) => {
      expect(isAllowedHost(host)).toBe(true);
    },
  );

  it.each(['evil.example', '127.0.0.1.evil.com', '169.254.169.254', '', undefined])(
    'rejects %s',
    (host) => {
      expect(isAllowedHost(host)).toBe(false);
    },
  );
});

describe('tokensMatch', () => {
  it('accepts an identical token', () => {
    expect(tokensMatch('abc', 'abc')).toBe(true);
  });

  it('rejects missing, different, and different-length tokens', () => {
    expect(tokensMatch(undefined, 'abc')).toBe(false);
    expect(tokensMatch('abd', 'abc')).toBe(false);
    expect(tokensMatch('ab', 'abc')).toBe(false);
  });
});

describe('Host header allow-list', () => {
  it('rejects a bad Host header with an ApiError envelope', async () => {
    ctx = await createTestApp();
    const res = await ctx.app.inject({
      method: 'GET',
      url: '/api/health',
      headers: { host: 'evil.example' },
    });
    expect(res.statusCode).toBe(403);
    expect(apiErrorSchema.parse(res.json()).error.code).toBe('HOST_NOT_ALLOWED');
  });

  it.each(['localhost:5173', '127.0.0.1:8787', '[::1]:8787'])('allows Host %s', async (host) => {
    ctx = await createTestApp();
    const res = await ctx.app.inject({ method: 'GET', url: '/api/health', headers: { host } });
    expect(res.statusCode).toBe(200);
  });
});

describe('session token', () => {
  it('rejects a mutation without a token', async () => {
    ctx = await createTestApp();
    const res = await ctx.app.inject({
      method: 'POST',
      url: '/api/projects',
      headers: { host: '127.0.0.1:8787' },
      payload: { name: 'no token' },
    });
    expect(res.statusCode).toBe(401);
    expect(apiErrorSchema.parse(res.json()).error.code).toBe('UNAUTHORIZED');
  });

  it('rejects a mutation with a wrong token', async () => {
    ctx = await createTestApp();
    const res = await ctx.app.inject({
      method: 'POST',
      url: '/api/projects',
      headers: { host: '127.0.0.1:8787', 'x-session-token': 'wrong' },
      payload: { name: 'wrong token' },
    });
    expect(res.statusCode).toBe(401);
  });

  it('accepts a mutation with the launch token', async () => {
    ctx = await createTestApp();
    const res = await ctx.app.inject({
      method: 'POST',
      url: '/api/projects',
      headers: { host: '127.0.0.1:8787', 'x-session-token': ctx.sessionToken },
      payload: { name: 'with token' },
    });
    expect(res.statusCode).toBe(201);
    expect(projectSchema.parse(res.json()).name).toBe('with token');
  });
});

describe('bootstrap endpoint', () => {
  it('hands the token to same-origin requests', async () => {
    ctx = await createTestApp();
    const res = await ctx.app.inject({
      method: 'GET',
      url: '/api/bootstrap',
      headers: { host: '127.0.0.1:8787' },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ token: ctx.sessionToken });
  });

  it('rejects cross-origin readers', async () => {
    ctx = await createTestApp();
    const res = await ctx.app.inject({
      method: 'GET',
      url: '/api/bootstrap',
      headers: { host: '127.0.0.1:8787', origin: 'http://evil.example' },
    });
    expect(res.statusCode).toBe(403);
    expect(apiErrorSchema.parse(res.json()).error.code).toBe('ORIGIN_NOT_ALLOWED');
  });

  it('with WEB_ORIGIN=auto accepts the request Host origin and rejects others', async () => {
    ctx = await createTestApp({ SERVE_WEB: '1', WEB_ORIGIN: 'auto' });
    const allowed = await ctx.app.inject({
      method: 'GET',
      url: '/api/bootstrap',
      headers: { host: '127.0.0.1:54321', origin: 'http://127.0.0.1:54321' },
    });
    expect(allowed.statusCode).toBe(200);
    expect(allowed.json()).toEqual({ token: ctx.sessionToken });

    const foreign = await ctx.app.inject({
      method: 'GET',
      url: '/api/bootstrap',
      headers: { host: '127.0.0.1:54321', origin: 'http://evil.example' },
    });
    expect(foreign.statusCode).toBe(403);
    expect(apiErrorSchema.parse(foreign.json()).error.code).toBe('ORIGIN_NOT_ALLOWED');
  });
});

describe('CORS', () => {
  it('allows the web origin on preflight', async () => {
    ctx = await createTestApp();
    const res = await ctx.app.inject({
      method: 'OPTIONS',
      url: '/api/projects',
      headers: {
        host: '127.0.0.1:8787',
        origin: 'http://localhost:5173',
        'access-control-request-method': 'POST',
        'access-control-request-headers': 'content-type,x-session-token',
      },
    });
    expect(res.statusCode).toBe(204);
    expect(res.headers['access-control-allow-origin']).toBe('http://localhost:5173');
  });

  it('does not allow a foreign origin', async () => {
    ctx = await createTestApp();
    const res = await ctx.app.inject({
      method: 'OPTIONS',
      url: '/api/projects',
      headers: {
        host: '127.0.0.1:8787',
        origin: 'http://evil.example',
        'access-control-request-method': 'POST',
      },
    });
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  });
});

describe('CSP headers (production only)', () => {
  it('sets a restrictive CSP when SERVE_WEB=1', async () => {
    ctx = await createTestApp({ SERVE_WEB: '1' });
    const res = await ctx.app.inject({
      method: 'GET',
      url: '/api/health',
      headers: { host: '127.0.0.1:8787' },
    });
    expect(res.statusCode).toBe(200);
    const csp = res.headers['content-security-policy'];
    expect(csp).toBe(
      "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; " +
        "img-src 'self' blob: data:; connect-src 'self'; font-src 'self'; " +
        "frame-ancestors 'none'; object-src 'none'; base-uri 'self'",
    );
    expect(csp).not.toContain("'unsafe-eval'");
    expect(csp).toContain("script-src 'self'");
    expect(csp).toContain("style-src 'self' 'unsafe-inline'");
    expect(csp).toContain("img-src 'self' blob: data:");
    expect(csp).toContain("connect-src 'self'");
    expect(csp).toContain("font-src 'self'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("base-uri 'self'");
    // No 'unsafe-inline' for scripts.
    expect(csp).not.toContain("script-src 'self' 'unsafe-inline'");
    await ctx.cleanup();
    ctx = undefined;
  });

  it('does not set CSP when SERVE_WEB=0 (dev mode)', async () => {
    ctx = await createTestApp({ SERVE_WEB: '0' });
    const res = await ctx.app.inject({
      method: 'GET',
      url: '/api/health',
      headers: { host: '127.0.0.1:8787' },
    });
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-security-policy']).toBeUndefined();
    await ctx.cleanup();
    ctx = undefined;
  });
});
