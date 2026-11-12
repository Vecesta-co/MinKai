import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { DestinationStream } from 'pino';
import { buildApp, type BuiltApp } from '../src/app.js';
import { parseConfig } from '../src/config.js';
import type { HardwareSystem } from '../src/hardware/setup.js';
import { createLogger } from '../src/logger.js';
import type { ProviderRegistry } from '../src/providers/registry.js';

export interface TestContext extends BuiltApp {
  logLines: string[];
  cleanup: () => Promise<void>;
}

export async function createTestApp(
  env: Record<string, string> = {},
  hardware?: HardwareSystem,
  registry?: ProviderRegistry,
): Promise<TestContext> {
  const logLines: string[] = [];
  const capture: DestinationStream = {
    write: (msg) => {
      logLines.push(msg);
    },
  };
  // libsql on Windows holds file handles until process exit, so the DB stays
  // :memory:; assets need a real directory, so give them a temp dir of their own.
  const config = parseConfig({
    DATA_DIR: ':memory:',
    LOG_LEVEL: 'info',
    SSE_HEARTBEAT_MS: '100',
    ...env,
  });
  const assetDir = mkdtempSync(join(tmpdir(), 'minkai-api-assets-'));
  const logger = createLogger(config.logLevel, capture);
  const built = await buildApp({ config, logger, hardware, registry, assetDir });
  return {
    ...built,
    logLines,
    cleanup: async () => {
      await built.app.close();
      rmSync(assetDir, { recursive: true, force: true });
    },
  };
}
