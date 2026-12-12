// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { HardwareProfile, ModelInfo } from '@minkai/shared';
import { ThemeProvider } from '@minkai/ui';
import { FitBadge } from '../src/components/studio/fit-badge';
import { stubDomApis } from './dom-setup';

stubDomApis();

// A local ComfyUI model carries the template's VRAM/RAM requirement, so the
// Phase 3 fit engine must badge it just like any other local model.
const LOCAL_MODEL: ModelInfo = {
  id: 'comfyui-sd15-t2i',
  name: 'SD 1.5 (ComfyUI)',
  provider: 'comfyui',
  capabilities: ['text-to-image'],
  params: { type: 'object' },
  defaults: { width: 512, height: 512, steps: 20, guidance: 7.5 },
  requirement: { minVramGb: 4, recommendedVramGb: 6, minRamGb: 8, diskGb: 2.2 },
};

const HOSTED_MODEL: ModelInfo = {
  ...LOCAL_MODEL,
  id: 'fal-flux-dev',
  provider: 'fal',
  requirement: null,
};

function profile(vramTotalGb: number): HardwareProfile {
  return {
    cpu: { model: 'Test CPU', vendor: 'GenuineTest', physicalCores: 8, threads: 16, arch: 'x64' },
    memory: { totalGb: 32, freeGb: 16 },
    gpus: [
      {
        vendor: 'nvidia',
        name: 'NVIDIA Test GPU',
        vramTotalGb,
        vramFreeGb: vramTotalGb,
        driver: '555.0',
        backend: 'cuda',
        unifiedMemory: false,
        source: 'nvidia-smi',
      },
    ],
    disk: { modelsDirFreeGb: 100 },
    os: { platform: 'win32', release: '10.0' },
    tier: 'high',
    warnings: [],
  };
}

function renderBadge(model: ModelInfo, hardware: HardwareProfile | null) {
  return render(
    <ThemeProvider>
      <FitBadge model={model} profile={hardware} />
    </ThemeProvider>,
  );
}

afterEach(cleanup);

describe('FitBadge on local models', () => {
  it('badges a local ComfyUI model that meets the recommended VRAM', () => {
    renderBadge(LOCAL_MODEL, profile(8));
    expect(screen.getByText('Runs well')).toBeDefined();
  });

  it('badges a local ComfyUI model whose GPU is below the minimum', () => {
    renderBadge(LOCAL_MODEL, profile(2));
    expect(screen.getByText("Won't fit")).toBeDefined();
  });

  it('shows Fit unknown for a local model before a hardware scan', () => {
    renderBadge(LOCAL_MODEL, null);
    expect(screen.getByText('Fit unknown')).toBeDefined();
  });

  it('renders nothing for a hosted model with no requirement', () => {
    const { container } = renderBadge(HOSTED_MODEL, profile(8));
    expect(container.textContent).toBe('');
  });
});
