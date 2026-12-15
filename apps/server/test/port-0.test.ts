import { describe, expect, it } from 'vitest';
import { parseConfig } from '../src/config.js';
import { createLogger } from '../src/logger.js';
import { listenWithHandshake } from '../src/main.js';
import { createTestApp } from './helpers.js';

describe('port-0 handshake (MINKAI_READY)', () => {
  it('prints exactly one MINKAI_READY line when listening on port 0', async () => {
    const config = parseConfig({ PORT: '0', SERVE_WEB: '0', DATA_DIR: ':memory:' });
    const logger = createLogger(config.logLevel);
    const ctx = await createTestApp({ PORT: '0', SERVE_WEB: '0' });
    try {
      const written: string[] = [];
      const originalWrite = process.stdout.write.bind(process.stdout);
      process.stdout.write = (chunk: string | Uint8Array): boolean => {
        written.push(typeof chunk === 'string' ? chunk : Buffer.from(chunk).toString('utf8'));
        return true;
      };
      try {
        await listenWithHandshake(ctx.app, config, logger);

        const readyLines = written.filter((line) => line.startsWith('MINKAI_READY '));
        expect(readyLines).toHaveLength(1);
        const readyLine = readyLines[0];
        if (!readyLine) throw new Error('MINKAI_READY line not found');

        const payload = JSON.parse(readyLine.slice('MINKAI_READY '.length));
        expect(payload.host).toBe('127.0.0.1');
        expect(payload.port).toBeGreaterThan(0);
      } finally {
        process.stdout.write = originalWrite;
        await ctx.app.close();
      }
    } finally {
      await ctx.cleanup();
    }
  });
});
