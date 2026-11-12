import type { DestinationStream } from 'pino';
import { buildApp, type BuiltApp } from '../src/app.js';
import { parseConfig } from '../src/config.js';
import type { HardwareSystem } from '../src/hardware/setup.js';
import { createLogger } from '../src/logger.js';

export interface TestContext extends BuiltApp {
  logLines: string[];
  cleanup: () => Promise<void>;
}

export async function createTestApp(
  env: Record<string, string> = {},
  hardware?: HardwareSystem,
): Promise<TestContext> {
  const logLines: string[] = [];
  const capture: DestinationStream = {
    write: (msg) => {
      logLines.push(msg);
    },
  };
  // libsql on Windows holds file handles until process exit, so tests use :memory:.
  const config = parseConfig({
    DATA_DIR: ':memory:',
    LOG_LEVEL: 'info',
    SSE_HEARTBEAT_MS: '100',
    ...env,
  });
  const logger = createLogger(config.logLevel, capture);
  const built = await buildApp({ config, logger, hardware });
  return {
    ...built,
    logLines,
    cleanup: async () => {
      await built.app.close();
    },
  };
}
