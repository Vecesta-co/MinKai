import { afterEach, describe, expect, it } from 'vitest';
import { hardwareProfileSchema, liveStatsSchema, type LiveStats } from '@minkai/shared';
import type { Db } from '../src/db/index.js';
import { writeSetting } from '../src/db/settings.js';
import { readBaseSpecs } from '../src/hardware/generic.js';
import { createNvidiaProbe } from '../src/hardware/nvidia.js';
import { nodeFallbackSpecs } from '../src/hardware/node-base.js';
import { HardwareProfiler } from '../src/hardware/profiler.js';
import {
  createOverrideLoader,
  HARDWARE_OVERRIDE_KEY,
  type HardwareSystem,
} from '../src/hardware/setup.js';
import { fakeRunner, fakeSi, fixture, ok } from './hardware-helpers.js';
import { createTestApp, type TestContext } from './helpers.js';

const HOST = { host: '127.0.0.1:8787' };

function mockHardware(dbRef: { current: Db | null }): {
  hardware: HardwareSystem;
  calls: { base: number; live: number };
} {
  const calls = { base: 0, live: 0 };
  const profiler = new HardwareProfiler({
    probes: [createNvidiaProbe(fakeRunner({ 'nvidia-smi': ok(fixture('nvidia-single.txt')) }))],
    readBase: async () => {
      calls.base += 1;
      return readBaseSpecs(fakeSi('si-multi-gpu.json'));
    },
    readDiskFreeGb: async () => 400,
    loadOverride: async () => (dbRef.current ? createOverrideLoader(dbRef.current)() : null),
    fallbackSpecs: nodeFallbackSpecs,
  });
  const hardware: HardwareSystem = {
    profiler,
    readLive: async (): Promise<LiveStats> => {
      calls.live += 1;
      return { ramFreeGb: 8, vramFreeGb: 23.5, at: new Date().toISOString() };
    },
  };
  return { hardware, calls };
}

let ctx: TestContext | undefined;

afterEach(async () => {
  await ctx?.cleanup();
  ctx = undefined;
});

async function start(): Promise<{ calls: { base: number; live: number } }> {
  const dbRef: { current: Db | null } = { current: null };
  const { hardware, calls } = mockHardware(dbRef);
  ctx = await createTestApp({}, hardware);
  dbRef.current = ctx.db;
  return { calls };
}

describe('GET /api/system/profile', () => {
  it('returns a schema-valid profile and caches it for 30 s', async () => {
    const { calls } = await start();
    const first = await ctx!.app.inject({
      method: 'GET',
      url: '/api/system/profile',
      headers: HOST,
    });
    expect(first.statusCode).toBe(200);
    const profile = hardwareProfileSchema.parse(first.json());
    expect(profile.tier).toBe('high');
    expect(profile.gpus[0]?.source).toBe('nvidia-smi');
    const second = await ctx!.app.inject({
      method: 'GET',
      url: '/api/system/profile',
      headers: HOST,
    });
    expect(second.statusCode).toBe(200);
    expect(calls.base).toBe(1);
  });
});

describe('POST /api/system/refresh', () => {
  it('requires the session token and bypasses the cache', async () => {
    const { calls } = await start();
    const denied = await ctx!.app.inject({
      method: 'POST',
      url: '/api/system/refresh',
      headers: HOST,
    });
    expect(denied.statusCode).toBe(401);
    await ctx!.app.inject({ method: 'GET', url: '/api/system/profile', headers: HOST });
    const res = await ctx!.app.inject({
      method: 'POST',
      url: '/api/system/refresh',
      headers: { ...HOST, 'x-session-token': ctx!.sessionToken },
    });
    expect(res.statusCode).toBe(200);
    expect(hardwareProfileSchema.safeParse(res.json()).success).toBe(true);
    expect(calls.base).toBe(2);
  });
});

describe('hardware override', () => {
  it('round-trips through settings and changes the profile', async () => {
    await start();
    const empty = await ctx!.app.inject({
      method: 'GET',
      url: '/api/system/override',
      headers: HOST,
    });
    expect(empty.json()).toEqual({});

    const override = { tier: 'workstation', memoryTotalGb: 64 };
    const put = await ctx!.app.inject({
      method: 'PUT',
      url: '/api/system/override',
      headers: { ...HOST, 'x-session-token': ctx!.sessionToken },
      payload: override,
    });
    expect(put.statusCode).toBe(200);
    expect(put.json()).toEqual(override);

    const got = await ctx!.app.inject({
      method: 'GET',
      url: '/api/system/override',
      headers: HOST,
    });
    expect(got.json()).toEqual(override);

    const refreshed = await ctx!.app.inject({
      method: 'POST',
      url: '/api/system/refresh',
      headers: { ...HOST, 'x-session-token': ctx!.sessionToken },
    });
    const profile = hardwareProfileSchema.parse(refreshed.json());
    expect(profile.tier).toBe('workstation');
    expect(profile.memory.totalGb).toBe(64);
    expect(profile.warnings).toContain('Manual hardware override is active.');

    const cleared = await ctx!.app.inject({
      method: 'PUT',
      url: '/api/system/override',
      headers: { ...HOST, 'x-session-token': ctx!.sessionToken },
      payload: {},
    });
    expect(cleared.json()).toEqual({});

    const afterClear = await ctx!.app.inject({
      method: 'POST',
      url: '/api/system/refresh',
      headers: { ...HOST, 'x-session-token': ctx!.sessionToken },
    });
    const clearedProfile = hardwareProfileSchema.parse(afterClear.json());
    expect(clearedProfile.warnings).not.toContain('Manual hardware override is active.');
    expect(clearedProfile.tier).not.toBe('workstation');
  });

  it('rejects invalid overrides and unauthenticated writes', async () => {
    await start();
    const invalid = await ctx!.app.inject({
      method: 'PUT',
      url: '/api/system/override',
      headers: { ...HOST, 'x-session-token': ctx!.sessionToken },
      payload: { tier: 'ultra' },
    });
    expect(invalid.statusCode).toBe(400);
    expect(invalid.json().error.code).toBe('VALIDATION_ERROR');
    const denied = await ctx!.app.inject({
      method: 'PUT',
      url: '/api/system/override',
      headers: HOST,
      payload: { tier: 'mid' },
    });
    expect(denied.statusCode).toBe(401);
  });

  it('survives a corrupted stored override', async () => {
    await start();
    await writeSetting(ctx!.db, HARDWARE_OVERRIDE_KEY, '{corrupted json');
    const got = await ctx!.app.inject({
      method: 'GET',
      url: '/api/system/override',
      headers: HOST,
    });
    expect(got.json()).toEqual({});
    const refreshed = await ctx!.app.inject({
      method: 'POST',
      url: '/api/system/refresh',
      headers: { ...HOST, 'x-session-token': ctx!.sessionToken },
    });
    expect(refreshed.statusCode).toBe(200);
    expect(hardwareProfileSchema.safeParse(refreshed.json()).success).toBe(true);
  });
});

describe('GET /api/system/live (SSE)', () => {
  it('streams schema-valid stats every 2 s while subscribed', async () => {
    const { calls } = await start();
    const baseUrl = await ctx!.app.listen({ host: '127.0.0.1', port: 0 });
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    let text = '';
    try {
      const res = await fetch(`${baseUrl}/api/system/live`, { signal: controller.signal });
      expect(res.status).toBe(200);
      expect(res.headers.get('content-type')).toContain('text/event-stream');
      if (!res.body) throw new Error('SSE response has no body');
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      while ((text.match(/event: stats/g) ?? []).length < 2) {
        const { done, value } = await reader.read();
        if (done) break;
        text += decoder.decode(value, { stream: true });
      }
    } catch (error) {
      if (!(error instanceof Error && error.name === 'AbortError')) throw error;
    } finally {
      clearTimeout(timer);
      controller.abort();
    }
    const events = [...text.matchAll(/event: stats\ndata: (.+)\n/g)].map(
      (match) => JSON.parse(match[1] ?? '') as unknown,
    );
    expect(events.length).toBeGreaterThanOrEqual(2);
    for (const event of events) {
      const stats = liveStatsSchema.parse(event);
      expect(stats.ramFreeGb).toBe(8);
      expect(stats.vramFreeGb).toBe(23.5);
    }
    expect(calls.live).toBeGreaterThanOrEqual(2);
  });
});
