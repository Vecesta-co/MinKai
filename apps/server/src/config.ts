import { z } from 'zod';

const logLevelSchema = z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']);
export type LogLevel = z.infer<typeof logLevelSchema>;

const envSchema = z.object({
  HOST: z
    .string()
    .refine((host) => host === '127.0.0.1' || host === '::1', {
      message: 'HOST must be a literal loopback address (127.0.0.1 or ::1).',
    })
    .default('127.0.0.1'),
  // PORT=0 means an ephemeral port chosen by the OS; the chosen port is
  // reported on stdout as MINKAI_READY so the Tauri shell can read it.
  PORT: z.coerce.number().int().min(0).max(65535).default(8787),
  DATA_DIR: z.string().min(1).default('./data'),
  // 'auto' pins the allowed web origin to the actual loopback origin once the
  // ephemeral port is bound (desktop sidecar with PORT=0 and SERVE_WEB=1).
  WEB_ORIGIN: z.union([z.literal('auto'), z.url()]).default('http://localhost:5173'),
  SERVE_WEB: z.enum(['0', '1']).default('0'),
  LOG_LEVEL: logLevelSchema.default('info'),
  SSE_HEARTBEAT_MS: z.coerce.number().int().min(100).max(300000).default(15000),
});

export interface Config {
  host: string;
  port: number;
  dataDir: string;
  webOrigin: string;
  logLevel: LogLevel;
  sseHeartbeatMs: number;
  serveWeb: boolean;
}

export class ConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ConfigError';
  }
}

export function parseConfig(env: Record<string, string | undefined>): Config {
  const result = envSchema.safeParse(env);
  if (!result.success) {
    const issues = result.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`);
    throw new ConfigError(`Invalid environment configuration: ${issues.join('; ')}`);
  }
  const parsed = result.data;
  return {
    host: parsed.HOST,
    port: parsed.PORT,
    dataDir: parsed.DATA_DIR,
    webOrigin: parsed.WEB_ORIGIN,
    logLevel: parsed.LOG_LEVEL,
    sseHeartbeatMs: parsed.SSE_HEARTBEAT_MS,
    serveWeb: parsed.SERVE_WEB === '1',
  };
}
