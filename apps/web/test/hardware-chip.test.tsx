// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { HardwareProfile } from '@minkai/shared';
import { HardwareChip } from '../src/components/hardware-chip';
import { SYSTEM_LIVE_PATH } from '../src/lib/api-client';
import { HARDWARE_CHANGED_EVENT } from '../src/lib/use-hardware-profile';
import { stubDomApis } from './dom-setup';
import { FakeEventSource } from './fake-event-source';

stubDomApis();

const PROFILE: HardwareProfile = {
  cpu: { model: 'Test CPU', vendor: 'TestVendor', physicalCores: 8, threads: 16, arch: 'x64' },
  memory: { totalGb: 32, freeGb: 16 },
  gpus: [
    {
      vendor: 'nvidia',
      name: 'Test GPU',
      vramTotalGb: 24,
      vramFreeGb: 23,
      driver: '550.54.14',
      backend: 'cuda',
      unifiedMemory: false,
      source: 'nvidia-smi',
    },
  ],
  disk: { modelsDirFreeGb: 100 },
  os: { platform: 'win32', release: '10.0.26300' },
  tier: 'high',
  warnings: [],
};

let currentProfile: HardwareProfile = PROFILE;

function stubFetch(): void {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      const data =
        url === '/api/system/profile'
          ? currentProfile
          : { error: { code: 'NOT_FOUND', message: url } };
      return new Response(JSON.stringify(data), {
        status: url === '/api/system/profile' ? 200 : 404,
        headers: { 'content-type': 'application/json' },
      });
    }),
  );
}

beforeEach(() => {
  FakeEventSource.reset();
  currentProfile = PROFILE;
  stubFetch();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('HardwareChip', () => {
  it('shows the tier and subscribes to the live stats stream', async () => {
    render(<HardwareChip />);
    expect(await screen.findByText('High')).toBeDefined();
    expect(FakeEventSource.latest().url).toBe(SYSTEM_LIVE_PATH);
  });

  it('shows live free VRAM when the stream reports it', async () => {
    render(<HardwareChip />);
    await screen.findByText('High');
    act(() => {
      FakeEventSource.latest().emit('stats', {
        ramFreeGb: 16,
        vramFreeGb: 20.5,
        at: new Date().toISOString(),
      });
    });
    expect(await screen.findByText(/20\.5 GB VRAM free/)).toBeDefined();
  });

  it('falls back to free RAM when VRAM is unavailable', async () => {
    render(<HardwareChip />);
    await screen.findByText('High');
    act(() => {
      FakeEventSource.latest().emit('stats', {
        ramFreeGb: 12.25,
        vramFreeGb: null,
        at: new Date().toISOString(),
      });
    });
    expect(await screen.findByText(/12\.3 GB RAM free/)).toBeDefined();
  });

  it('ignores malformed stats payloads', async () => {
    render(<HardwareChip />);
    await screen.findByText('High');
    act(() => {
      FakeEventSource.latest().emit('stats', { nonsense: true });
    });
    expect(screen.queryByText(/VRAM free/)).toBeNull();
    expect(screen.queryByText(/RAM free/)).toBeNull();
  });

  it('re-syncs the tier when another surface refreshes the profile', async () => {
    render(<HardwareChip />);
    await screen.findByText('High');
    currentProfile = { ...PROFILE, tier: 'workstation' };
    act(() => {
      window.dispatchEvent(new Event(HARDWARE_CHANGED_EVENT));
    });
    expect(await screen.findByText('Workstation')).toBeDefined();
  });

  it('closes the stream on unmount', async () => {
    const view = render(<HardwareChip />);
    await screen.findByText('High');
    const source = FakeEventSource.latest();
    view.unmount();
    expect(source.closed).toBe(true);
  });
});
