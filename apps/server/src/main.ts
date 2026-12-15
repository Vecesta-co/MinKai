import { buildApp } from './app.js';
import { ConfigError, parseConfig } from './config.js';
import type { Config } from './config.js';
import { createLogger } from './logger.js';
import type { FastifyInstance } from 'fastify';
import type { Logger } from 'pino';

const MAX_LISTEN_RETRIES = 3;
const LISTEN_BACKOFF_MS = 200;

// Listens on the configured port (0 = ephemeral) with EADDRINUSE retry, then
// prints exactly one machine-readable MINKAI_READY line to stdout for the
// Tauri sidecar to parse. Exported so it can be unit-tested without spawning
// a process.
export async function listenWithHandshake(
  app: FastifyInstance,
  config: Config,
  logger: Logger,
): Promise<void> {
  let lastError: Error | null = null;
  for (let attempt = 0; attempt < MAX_LISTEN_RETRIES; attempt += 1) {
    try {
      const address = await app.listen({ host: config.host, port: config.port });
      const url = address as string;
      // Fastify returns the full listen URL (e.g. http://127.0.0.1:8787).
      const portMatch = url.match(/:(\d+)\/?$/);
      const port = portMatch ? Number(portMatch[1]) : config.port;
      // Machine-readable handshake for the Tauri sidecar: exactly one line,
      // nothing else on it.
      process.stdout.write(`MINKAI_READY ${JSON.stringify({ host: config.host, port })}\n`);
      logger.info({ host: config.host, port }, 'MinKai server listening');
      return;
    } catch (caught) {
      lastError = caught as Error;
      const isAddressInUse = (lastError as NodeJS.ErrnoException).code === 'EADDRINUSE';
      if (!isAddressInUse || config.port === 0 || attempt === MAX_LISTEN_RETRIES - 1) {
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, LISTEN_BACKOFF_MS * (attempt + 1)));
    }
  }
  if (lastError !== null) {
    throw lastError;
  }
  throw new Error('Failed to listen on any port');
}

async function main(): Promise<void> {
  const config = parseConfig(process.env);
  const logger = createLogger(config.logLevel);
  const { app } = await buildApp({ config, logger });

  await listenWithHandshake(app, config, logger);

  const shutdown = (): void => {
    void app.close().then(() => {
      process.exit(0);
    });
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  process.stderr.write(`${error instanceof ConfigError ? message : `Fatal: ${message}`}\n`);
  process.exit(1);
});
