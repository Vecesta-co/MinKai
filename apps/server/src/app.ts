import { readFileSync } from 'node:fs';
import type { IncomingMessage, Server, ServerResponse } from 'node:http';
import { fileURLToPath } from 'node:url';
import Fastify, { type FastifyBaseLogger, type FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import type { Client } from '@libsql/client';
import type { Logger } from 'pino';
import { z } from 'zod';
import type { Health } from '@minkai/shared';
import { AssetStore } from './assets/store.js';
import { AppService } from './apps/service.js';
import { AppStore } from './apps/store.js';
import type { CanvasRunner } from './canvas/runner.js';
import { createCanvasRunner } from './canvas/setup.js';
import type { Config } from './config.js';
import { openDb, type Db } from './db/index.js';
import { runMigrations } from './db/migrate.js';
import { errorHandler, notFoundHandler } from './errors.js';
import { createHardwareSystem, type HardwareSystem } from './hardware/setup.js';
import { JobEngine } from './jobs/engine.js';
import { ProviderRegistry } from './providers/registry.js';
import { PresetService } from './presets/service.js';
import { PresetStore } from './presets/store.js';
import { registerAssetRoutes } from './routes/assets.js';
import { registerAppRoutes } from './routes/apps.js';
import { registerCanvasRoutes } from './routes/canvas.js';
import { registerComfyRoutes } from './routes/comfy.js';
import { registerJobRoutes } from './routes/jobs.js';
import { registerLlmRoutes } from './routes/llm.js';
import { registerModelRoutes } from './routes/models.js';
import { registerProjectRoutes } from './routes/projects.js';
import { registerProviderRoutes } from './routes/providers.js';
import { registerPresetRoutes } from './routes/presets.js';
import { registerSystemRoutes } from './routes/system.js';
import { createSessionToken, registerSecurity } from './security.js';
import { registerStatic } from './static.js';
import { SseManager } from './sse.js';
import { MASTER_KEY_ENV, resolveMasterKey } from './vault/master-key.js';
import { KeyVault } from './vault/store.js';

export interface AppDeps {
  config: Config;
  logger: Logger;
  hardware?: HardwareSystem;
  registry?: ProviderRegistry;
  // Asset storage is always on disk; tests keep the DB in :memory: but point
  // assets at a real temp dir. Defaults to config.dataDir in production.
  assetDir?: string;
}

export interface BuiltApp {
  app: FastifyInstance;
  db: Db;
  client: Client;
  sse: SseManager;
  sessionToken: string;
  engine: JobEngine;
  canvas: CanvasRunner;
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
      // 'auto' serves the web app from the server's own loopback origin, so
      // same-origin requests need no CORS grant and cross-origin ones get none.
      if (config.webOrigin === 'auto') return cb(null, false);
      cb(null, origin === config.webOrigin);
    },
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['content-type', 'x-session-token'],
  });

  const sessionToken = createSessionToken();
  registerSecurity(app, {
    webOrigin: config.webOrigin,
    sessionToken,
    isProduction: config.serveWeb,
  });

  const sse = new SseManager(config.sseHeartbeatMs);
  sse.start();

  const { key } = resolveMasterKey(config.dataDir, process.env[MASTER_KEY_ENV]);
  const vault = new KeyVault(db, key);
  const registry = deps.registry ?? new ProviderRegistry();
  const assets = new AssetStore(deps.assetDir ?? config.dataDir, db);
  const engine = new JobEngine({ db, registry, vault, assets, sse });
  await engine.start();
  const canvas = createCanvasRunner({ engine, assets, registry, vault, db, sse });
  const appService = new AppService(new AppStore(db), canvas, logger);
  const presetService = new PresetService(new PresetStore(db));
  await appService.seedBuiltins();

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
  registerProviderRoutes(app, registry, vault, db);
  registerComfyRoutes(app, registry, vault, db);
  registerLlmRoutes(app, registry, vault, db);
  registerModelRoutes(app);
  registerJobRoutes(app, engine, db);
  registerAssetRoutes(app, assets);
  registerCanvasRoutes(app, canvas);
  registerAppRoutes(app, appService);
  registerPresetRoutes(app, presetService);

  registerStatic(app, { config });

  app.addHook('onClose', async () => {
    engine.stop();
    sse.close();
    client.close();
  });

  return { app, db, client, sse, sessionToken, engine, canvas };
}
