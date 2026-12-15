import { readFileSync, existsSync, statSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { Config } from './config.js';

const WEB_DIST = fileURLToPath(new URL('../../../apps/web/dist', import.meta.url));

// Extension -> content type for common static assets.
const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript',
  '.mjs': 'application/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.ico': 'image/x-icon',
  '.wasm': 'application/wasm',
};

function mimeType(filePath: string): string {
  const ext = filePath.toLowerCase().slice(filePath.lastIndexOf('.'));
  return MIME_TYPES[ext] ?? 'application/octet-stream';
}

// One Node process serves Studio and /api. Gated behind config.serveWeb
// (SERVE_WEB=1) so dev/tests are unaffected.
export function registerStatic(app: FastifyInstance, options: { config: Config }): void {
  const { config } = options;
  if (!config.serveWeb) return;
  if (!existsSync(WEB_DIST)) return;

  app.addHook('onRequest', async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      await handleStaticRequest(request, reply);
    } catch (err) {
      reply
        .code(500)
        .send(`Static handler error: ${err instanceof Error ? err.message : String(err)}`);
    }
  });
}

async function handleStaticRequest(request: FastifyRequest, reply: FastifyReply): Promise<void> {
  // Only GET/HEAD are served statically; everything else passes through to
  // API routes. /api/* is never served from static.
  if (request.method !== 'GET' && request.method !== 'HEAD') return;
  if (request.url.startsWith('/api')) return;

  const url = new URL(request.url, `http://${request.headers.host ?? 'localhost'}`);
  const pathname = url.pathname === '/' ? '/index.html' : url.pathname;

  // Strip leading slash so resolve() treats it as relative to WEB_DIST.
  const relative = pathname.startsWith('/') ? pathname.slice(1) : pathname;
  const resolved = resolve(WEB_DIST, relative);

  // Path-traversal guard: resolved path must stay inside WEB_DIST.
  if (resolved !== WEB_DIST && !resolved.startsWith(WEB_DIST + sep)) {
    reply.code(404).send();
    return;
  }

  if (existsSync(resolved) && statSync(resolved).isFile()) {
    if (resolved === join(WEB_DIST, 'index.html')) {
      reply.header('cache-control', 'no-cache');
    } else {
      // Hashed asset filenames are immutable; cache aggressively.
      reply.header('cache-control', 'public, max-age=31536000, immutable');
    }
    reply.type(mimeType(resolved));
    if (request.method === 'HEAD') {
      reply.send();
    } else {
      reply.send(readFileSync(resolved));
    }
    return;
  }

  // SPA fallback: client-side routing handles unknown paths.
  const indexPath = join(WEB_DIST, 'index.html');
  reply.header('cache-control', 'no-cache');
  reply.type('text/html; charset=utf-8');
  reply.send(readFileSync(indexPath));
}
