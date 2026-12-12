// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ComfyStatus, ProviderSettings } from '@minkai/shared';
import { ThemeProvider } from '@minkai/ui';
import { ComfyPanel } from '../src/components/providers/comfy-panel';
import { stubDomApis } from './dom-setup';

stubDomApis();

const REACHABLE: ComfyStatus = {
  reachable: true,
  baseUrl: 'http://127.0.0.1:8188',
  version: '0.3.60',
  devices: [{ name: 'NVIDIA Test GPU', type: 'cuda', vramTotalBytes: 8 * 1024 ** 3 }],
  nodeCount: 120,
  models: { checkpoints: ['v1-5-pruned-emaonly-fp16.safetensors'] },
  templates: [
    {
      id: 'comfyui-sd15-t2i',
      name: 'SD 1.5 (ComfyUI)',
      ready: true,
      missingNodes: [],
      missingModels: [],
      message: null,
    },
    {
      id: 'comfyui-wan22-t2v',
      name: 'Wan 2.2 (ComfyUI)',
      ready: false,
      missingNodes: [],
      missingModels: [
        {
          filename: 'wan2.2_ti2v_5B_fp16.safetensors',
          folder: 'diffusion_models',
          path: 'models/diffusion_models/wan2.2_ti2v_5B_fp16.safetensors',
          nodeId: '1',
          classType: 'UNETLoader',
          input: 'unet_name',
          source: 'https://huggingface.co/Comfy-Org/Wan_2.2_ComfyUI_Repackaged',
        },
      ],
      message: 'Missing 1 model file.',
    },
  ],
  installGuide: null,
  error: null,
};

const UNREACHABLE: ComfyStatus = {
  reachable: false,
  baseUrl: 'http://127.0.0.1:8188',
  version: null,
  devices: [],
  nodeCount: 0,
  models: {},
  templates: [],
  installGuide:
    'Install ComfyUI from github.com/comfyanonymous/ComfyUI and start it on 127.0.0.1:8188. MinKai never downloads weights.',
  error: 'connect ECONNREFUSED 127.0.0.1:8188',
};

interface FetchCall {
  url: string;
  method: string;
  body: unknown;
  headers: Record<string, string>;
}

function stubApi(status: ComfyStatus) {
  const state = {
    calls: [] as FetchCall[],
    settings: {} as ProviderSettings,
    status,
  };
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      const body = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined;
      state.calls.push({
        url,
        method,
        body,
        headers: (init?.headers ?? {}) as Record<string, string>,
      });
      const json = (data: unknown, statusCode = 200): Response =>
        new Response(JSON.stringify(data), {
          status: statusCode,
          headers: { 'content-type': 'application/json' },
        });
      if (url === '/api/bootstrap') return json({ token: 'test-token' });
      if (url === '/api/comfyui/status') return json(state.status);
      if (url === '/api/providers/comfyui/settings') {
        if (method === 'PUT') {
          state.settings = body as ProviderSettings;
          return json(state.settings);
        }
        return json(state.settings);
      }
      return json({ error: { code: 'NOT_FOUND', message: `Unexpected request: ${url}` } }, 404);
    }),
  );
  return state;
}

function renderPanel() {
  return render(
    <ThemeProvider>
      <ComfyPanel />
    </ThemeProvider>,
  );
}

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('ComfyPanel', () => {
  it('shows connection details and an actionable missing-model message when reachable', async () => {
    stubApi(REACHABLE);
    renderPanel();
    const panel = await screen.findByRole('region', { name: 'Local ComfyUI' });
    expect(within(panel).getByText('Connected')).toBeDefined();
    expect(within(panel).getByText('0.3.60')).toBeDefined();
    expect(within(panel).getByText('120')).toBeDefined();
    expect(within(panel).getByText('Missing 1 model file.')).toBeDefined();
    expect(within(panel).getByText('wan2.2_ti2v_5B_fp16.safetensors')).toBeDefined();
    expect(
      within(panel).getByText('models/diffusion_models/wan2.2_ti2v_5B_fp16.safetensors'),
    ).toBeDefined();
    expect(within(panel).getByRole('link', { name: 'download page' })).toBeDefined();
  });

  it('shows the install guide when ComfyUI is unreachable', async () => {
    stubApi(UNREACHABLE);
    renderPanel();
    const panel = await screen.findByRole('region', { name: 'Local ComfyUI' });
    expect(within(panel).getByText('Not reachable')).toBeDefined();
    expect(within(panel).getByText(/Install ComfyUI from github.com/)).toBeDefined();
    expect(within(panel).getByText(/ECONNREFUSED/)).toBeDefined();
  });

  it('saves the base URL with a session token, then re-checks the connection', async () => {
    const state = stubApi(REACHABLE);
    renderPanel();
    const panel = await screen.findByRole('region', { name: 'Local ComfyUI' });
    const input = within(panel).getByLabelText('Base URL') as HTMLInputElement;
    fireEvent.change(input, { target: { value: 'http://127.0.0.1:9000' } });
    fireEvent.click(within(panel).getByRole('button', { name: 'Save settings' }));
    await waitFor(() => {
      const put = state.calls.find(
        (c) => c.url === '/api/providers/comfyui/settings' && c.method === 'PUT',
      );
      expect(put?.body).toEqual({ baseUrl: 'http://127.0.0.1:9000' });
      expect(put?.headers['x-session-token']).toBe('test-token');
    });
    await waitFor(() => {
      expect(
        state.calls.filter((c) => c.url === '/api/comfyui/status').length,
      ).toBeGreaterThanOrEqual(2);
    });
  });

  it('surfaces a loading error with an alert', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({ error: { code: 'INTERNAL', message: 'bridge exploded' } }),
            { status: 500 },
          ),
      ),
    );
    renderPanel();
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('bridge exploded');
  });
});
