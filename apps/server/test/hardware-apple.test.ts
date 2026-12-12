import { describe, expect, it } from 'vitest';
import { createAppleProbe, parseAppleDisplays } from '../src/hardware/apple.js';
import { fakeRunner, fixture, ok } from './hardware-helpers.js';

describe('parseAppleDisplays', () => {
  it('reports Apple Silicon VRAM as unified total RAM', () => {
    const gpus = parseAppleDisplays(fixture('apple-m2-display.json'), 16);
    expect(gpus).toEqual([
      {
        vendor: 'apple',
        name: 'Apple M2',
        vramTotalGb: 16,
        vramFreeGb: null,
        driver: null,
        backend: 'metal',
        unifiedMemory: true,
        source: 'system_profiler',
      },
    ]);
  });

  it('ignores non-Apple GPUs (the generic probe covers those)', () => {
    expect(parseAppleDisplays(fixture('apple-intel-display.json'), 16)).toEqual([]);
  });

  it('returns nothing for garbage output', () => {
    expect(parseAppleDisplays('not json', 16)).toEqual([]);
    expect(parseAppleDisplays('{"SPDisplaysDataType": "nope"}', 16)).toEqual([]);
  });
});

describe('createAppleProbe', () => {
  const responses = {
    sysctl: ok(fixture('apple-m2-memsize.txt')),
    system_profiler: ok(fixture('apple-m2-display.json')),
  };

  it('combines sysctl memory with system_profiler displays', async () => {
    const probe = createAppleProbe(fakeRunner(responses));
    const result = await probe.run();
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.gpus[0]?.vramTotalGb).toBe(16);
      expect(result.gpus[0]?.unifiedMemory).toBe(true);
    }
  });

  it('fails structured when sysctl output is garbage', async () => {
    const probe = createAppleProbe(fakeRunner({ ...responses, sysctl: ok('not-a-number') }));
    expect(await probe.run()).toEqual({
      ok: false,
      reason: 'sysctl returned an invalid hw.memsize',
    });
  });

  it('fails structured when a command times out', async () => {
    const probe = createAppleProbe(
      fakeRunner({
        ...responses,
        system_profiler: { ok: false, reason: 'timed out after 3000 ms' },
      }),
    );
    expect(await probe.run()).toEqual({
      ok: false,
      reason: 'system_profiler: timed out after 3000 ms',
    });
  });

  it('succeeds with no GPUs on an Intel Mac', async () => {
    const probe = createAppleProbe(
      fakeRunner({ ...responses, system_profiler: ok(fixture('apple-intel-display.json')) }),
    );
    expect(await probe.run()).toEqual({ ok: true, gpus: [] });
  });
});
