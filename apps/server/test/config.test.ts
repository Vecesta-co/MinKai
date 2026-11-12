import { describe, expect, it } from 'vitest';
import { ConfigError, parseConfig } from '../src/config.js';

describe('parseConfig', () => {
  it('applies safe defaults', () => {
    expect(parseConfig({})).toEqual({
      host: '127.0.0.1',
      port: 8787,
      dataDir: './data',
      webOrigin: 'http://localhost:5173',
      logLevel: 'info',
      sseHeartbeatMs: 15000,
    });
  });

  it('accepts valid overrides', () => {
    const config = parseConfig({
      HOST: 'localhost',
      PORT: '9000',
      DATA_DIR: './tmp-data',
      WEB_ORIGIN: 'http://localhost:3000',
      LOG_LEVEL: 'debug',
      SSE_HEARTBEAT_MS: '500',
    });
    expect(config).toEqual({
      host: 'localhost',
      port: 9000,
      dataDir: './tmp-data',
      webOrigin: 'http://localhost:3000',
      logLevel: 'debug',
      sseHeartbeatMs: 500,
    });
  });

  it.each(['abc', '0', '70000', ''])('rejects PORT=%s', (port) => {
    expect(() => parseConfig({ PORT: port })).toThrow(ConfigError);
  });

  it('rejects an empty HOST', () => {
    expect(() => parseConfig({ HOST: '' })).toThrow(ConfigError);
  });

  it('rejects a non-URL WEB_ORIGIN', () => {
    expect(() => parseConfig({ WEB_ORIGIN: 'not-a-url' })).toThrow(ConfigError);
  });

  it('rejects an unknown LOG_LEVEL', () => {
    expect(() => parseConfig({ LOG_LEVEL: 'loud' })).toThrow(ConfigError);
  });

  it('rejects a heartbeat below 100ms', () => {
    expect(() => parseConfig({ SSE_HEARTBEAT_MS: '5' })).toThrow(ConfigError);
  });

  it('includes the failing field in the error message', () => {
    expect(() => parseConfig({ PORT: 'abc' })).toThrow(/PORT/);
  });
});
