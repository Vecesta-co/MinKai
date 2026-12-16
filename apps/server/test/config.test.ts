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
      serveWeb: false,
    });
  });

  it.each(['127.0.0.1', '::1'])('accepts loopback HOST=%s', (host) => {
    expect(parseConfig({ HOST: host }).host).toBe(host);
  });

  it('accepts valid overrides', () => {
    const config = parseConfig({
      PORT: '9000',
      DATA_DIR: './tmp-data',
      WEB_ORIGIN: 'http://localhost:3000',
      LOG_LEVEL: 'debug',
      SSE_HEARTBEAT_MS: '500',
    });
    expect(config).toEqual({
      host: '127.0.0.1',
      port: 9000,
      dataDir: './tmp-data',
      webOrigin: 'http://localhost:3000',
      logLevel: 'debug',
      sseHeartbeatMs: 500,
      serveWeb: false,
    });
  });

  it.each(['abc', '70000'])('rejects PORT=%s', (port) => {
    expect(() => parseConfig({ PORT: port })).toThrow(ConfigError);
  });

  it('accepts PORT=0 for ephemeral binding', () => {
    expect(parseConfig({ PORT: '0' }).port).toBe(0);
  });

  it.each(['', 'localhost', '0.0.0.0', '192.168.1.2', '::', 'example.com'])(
    'rejects non-loopback HOST=%s',
    (host) => {
      expect(() => parseConfig({ HOST: host })).toThrow(/HOST/);
    },
  );

  it('rejects a non-URL WEB_ORIGIN', () => {
    expect(() => parseConfig({ WEB_ORIGIN: 'not-a-url' })).toThrow(ConfigError);
  });

  it('accepts WEB_ORIGIN=auto for the ephemeral-port desktop sidecar', () => {
    expect(parseConfig({ WEB_ORIGIN: 'auto' }).webOrigin).toBe('auto');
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
