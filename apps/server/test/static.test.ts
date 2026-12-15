import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createTestApp } from './helpers.js';

const WEB_DIST = join(__dirname, '..', '..', 'web', 'dist');

// Pick a real hashed asset from the built web dist so the test doesn't depend
// on a specific filename.
function findAssetFileName(): string | null {
  if (!existsSync(WEB_DIST)) return null;
  const assetsDir = join(WEB_DIST, 'assets');
  if (!existsSync(assetsDir)) return null;
  const files = readdirSync(assetsDir).filter((f) => f.endsWith('.js') || f.endsWith('.css'));
  return files.length > 0 ? (files[0] ?? null) : null;
}

const assetFileName = findAssetFileName();
const assetUrl = assetFileName ? `/assets/${assetFileName}` : null;

describe('static serving (SERVE_WEB=1)', () => {
  it('serves index.html with no-cache for / (serveWeb=true)', async () => {
    const ctx = await createTestApp({ SERVE_WEB: '1' });
    try {
      const res = await ctx.app.inject({
        method: 'GET',
        url: '/',
        headers: { host: '127.0.0.1:8787' },
      });
      expect(res.statusCode).toBe(200);
      expect(res.headers['content-type']).toContain('text/html');
      expect(res.headers['cache-control']).toBe('no-cache');
    } finally {
      await ctx.cleanup();
    }
  });

  it('SPA fallback: unknown path returns index.html', async () => {
    const ctx = await createTestApp({ SERVE_WEB: '1' });
    try {
      const res = await ctx.app.inject({
        method: 'GET',
        url: '/studio/some/route',
        headers: { host: '127.0.0.1:8787' },
      });
      expect(res.statusCode).toBe(200);
      expect(res.headers['content-type']).toContain('text/html');
      expect(res.headers['cache-control']).toBe('no-cache');
    } finally {
      await ctx.cleanup();
    }
  });

  it('does not serve /api/* from static', async () => {
    const ctx = await createTestApp({ SERVE_WEB: '1' });
    try {
      const res = await ctx.app.inject({
        method: 'GET',
        url: '/api/health',
        headers: { host: '127.0.0.1:8787' },
      });
      expect(res.statusCode).toBe(200);
      expect(res.headers['content-type']).toContain('application/json');
    } finally {
      await ctx.cleanup();
    }
  });

  it.skipIf(!assetUrl)('serves a built asset with immutable cache headers', async () => {
    const ctx = await createTestApp({ SERVE_WEB: '1' });
    try {
      const res = await ctx.app.inject({
        method: 'GET',
        url: assetUrl!,
        headers: { host: '127.0.0.1:8787' },
      });
      expect(res.statusCode).toBe(200);
      expect(res.headers['cache-control']).toContain('immutable');
    } finally {
      await ctx.cleanup();
    }
  });
});
