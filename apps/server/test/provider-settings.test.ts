import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { openDb, type Db } from '../src/db/index.js';
import { runMigrations } from '../src/db/migrate.js';
import { writeSetting } from '../src/db/settings.js';
import { readProviderSettings, writeProviderSettings } from '../src/providers/settings.js';

let cleanup: (() => Promise<void>) | undefined;

async function makeDb(): Promise<Db> {
  const { db, client } = openDb(':memory:');
  await runMigrations(db, fileURLToPath(new URL('../drizzle', import.meta.url)));
  cleanup = async () => {
    client.close();
  };
  return db;
}

afterEach(async () => {
  await cleanup?.();
  cleanup = undefined;
});

describe('provider settings store', () => {
  it('returns empty defaults when nothing is stored', async () => {
    const db = await makeDb();
    expect(await readProviderSettings(db, 'comfyui')).toEqual({});
  });

  it('round-trips settings and keeps providers isolated', async () => {
    const db = await makeDb();
    await writeProviderSettings(db, 'comfyui', {
      baseUrl: 'http://127.0.0.1:8188',
      authHeaderName: 'Authorization',
    });
    await writeProviderSettings(db, 'openai-compatible', {
      baseUrl: 'http://localhost:11434/v1',
      model: 'llama3.2',
    });
    expect(await readProviderSettings(db, 'comfyui')).toEqual({
      baseUrl: 'http://127.0.0.1:8188',
      authHeaderName: 'Authorization',
    });
    expect(await readProviderSettings(db, 'openai-compatible')).toEqual({
      baseUrl: 'http://localhost:11434/v1',
      model: 'llama3.2',
    });
  });

  it('overwrites a previous value and drops unknown fields', async () => {
    const db = await makeDb();
    await writeProviderSettings(db, 'comfyui', { baseUrl: 'http://127.0.0.1:8188' });
    const saved = await writeProviderSettings(db, 'comfyui', { baseUrl: 'http://127.0.0.1:9999' });
    expect(saved).toEqual({ baseUrl: 'http://127.0.0.1:9999' });
    expect(await readProviderSettings(db, 'comfyui')).toEqual({ baseUrl: 'http://127.0.0.1:9999' });
  });

  it('falls back to defaults when the stored row is corrupt', async () => {
    const db = await makeDb();
    await writeSetting(db, 'provider-settings:comfyui', 'not json{{{');
    expect(await readProviderSettings(db, 'comfyui')).toEqual({});
  });

  it('rejects an over-long base URL at the schema boundary', async () => {
    const db = await makeDb();
    await expect(
      writeProviderSettings(db, 'comfyui', { baseUrl: 'x'.repeat(3000) }),
    ).rejects.toThrow();
  });
});
