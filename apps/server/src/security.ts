import { randomBytes, timingSafeEqual } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { AppError } from './errors.js';

const allowedHostnames = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);

export function isAllowedHost(hostHeader: string | undefined): boolean {
  if (!hostHeader) return false;
  const hostname = hostHeader.trim().toLowerCase();
  if (allowedHostnames.has(hostname)) return true;
  if (hostname.startsWith('[')) {
    const end = hostname.indexOf(']');
    return end !== -1 && allowedHostnames.has(hostname.slice(0, end + 1));
  }
  const colon = hostname.indexOf(':');
  if (colon === -1 || hostname.indexOf(':', colon + 1) !== -1) return false;
  return allowedHostnames.has(hostname.slice(0, colon));
}

export function createSessionToken(): string {
  return randomBytes(32).toString('hex');
}

export function tokensMatch(provided: string | undefined, expected: string): boolean {
  if (!provided) return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

const mutatingMethods = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export interface SecurityOptions {
  webOrigin: string;
  sessionToken: string;
}

export function registerSecurity(app: FastifyInstance, options: SecurityOptions): void {
  app.addHook('onRequest', async (request) => {
    if (!isAllowedHost(request.headers.host)) {
      throw new AppError(403, 'HOST_NOT_ALLOWED', 'Host header is not allowed');
    }
    if (mutatingMethods.has(request.method)) {
      const header = request.headers['x-session-token'];
      const provided = Array.isArray(header) ? header[0] : header;
      if (!tokensMatch(provided, options.sessionToken)) {
        throw new AppError(401, 'UNAUTHORIZED', 'Missing or invalid session token');
      }
    }
  });

  // Same-origin handoff: browsers send Origin on cross-origin fetches, never on
  // same-origin GETs, so a foreign Origin means a cross-site reader.
  app.get('/api/bootstrap', async (request) => {
    const origin = request.headers.origin;
    if (origin !== undefined && origin !== options.webOrigin) {
      throw new AppError(403, 'ORIGIN_NOT_ALLOWED', 'Bootstrap is same-origin only');
    }
    return { token: options.sessionToken };
  });
}
