import { readFileSync } from 'node:fs';
import type { IncomingMessage, Server, ServerResponse } from 'node:http';
import { fileURLToPath } from 'node:url';
import Fastify, { type FastifyBaseLogger, type FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import type { Client } from '@libsql/client';
import type { Logger } from 'pino';
import { z } from 'zod';
import type { Health } from '@minkai/shared';
import type { Config } from './config.js';
import { openDb, type Db } from './db/index.js';
import { runMigrations } from './db/migrate.js';
import { errorHandler, notFoundHandler } from './errors.js';
import { createHardwareSystem, type HardwareSystem } from './hardware/setup.js';
import { registerProjectRoutes } from './routes/projects.js';
import { registerSystemRoutes } from './routes/system.js';
import { createSessionToken, registerSecurity } from './security.js';
import { SseManager } from './sse.js';

export interface AppDeps {
  config: Config;
  logger: Logger;
  hardware?: HardwareSystem;
}

export interface BuiltApp {
  app: FastifyInstance;
  db: Db;
  client: Client;
  sse: SseManager;
  sessionToken: string;
}

const packageJsonSchema = z.object({ version: z.string().min(1) });

export async function buildApp(deps: AppDeps): Promise<BuiltApp> {
  const { config, logger } = deps;
  const pkg: unknown = JSON.parse(
    readFileSync(new URL('../package.json', import.meta.url), 'utf8'),
  );
  const { version } = packageJsonSchema.parse(pkg);

  const { db, client } = openDb(config.dataDir);
  await runMigrations(db, fileURLToPath(new URL('../drizzle', import.meta.url)));

  const app = Fastify<Server, IncomingMessage, ServerResponse, FastifyBaseLogger>({
    loggerInstance: logger,
    forceCloseConnections: true,
  });
  app.setErrorHandler(errorHandler);
  app.setNotFoundHandler(notFoundHandler);

  await app.register(cors, {
    origin: (origin, cb) => {
      if (origin === undefined) return cb(null, true);
      cb(null, origin === config.webOrigin);
    },
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['content-type', 'x-session-token'],
  });

  const sessionToken = createSessionToken();
  registerSecurity(app, { webOrigin: config.webOrigin, sessionToken });

  const sse = new SseManager(config.sseHeartbeatMs);
  sse.start();

  app.get('/api/health', async (): Promise<Health> => {
    return { status: 'ok', version, uptimeSeconds: Math.round(process.uptime()) };
  });

  app.get('/api/events', async (request, reply) => {
    reply.hijack();
    const header = request.headers['last-event-id'];
    const lastEventId = Array.isArray(header) ? header[0] : header;
    sse.addClient(reply.raw, lastEventId);
  });

  registerProjectRoutes(app, db);
  registerSystemRoutes(app, db, deps.hardware ?? createHardwareSystem(config.dataDir, db));

  app.addHook('onClose', async () => {
    sse.close();
    client.close();
  });

  return { app, db, client, sse, sessionToken };
}
