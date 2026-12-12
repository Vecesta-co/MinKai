// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ProviderInfo } from '@minkai/shared';
import { ThemeProvider } from '@minkai/ui';
import { ProvidersPage } from '../src/pages/providers';
import { stubDomApis } from './dom-setup';

stubDomApis();

const now = '2026-11-12T08:30:00.000Z';

interface MaskedKey {
  providerId: string;
  last4: string;
  updatedAt: string;
}

interface FetchCall {
  url: string;
  method: string;
  body: unknown;
  headers: Record<string, string>;
}

const BASE: Omit<ProviderInfo, 'key' | 'status'>[] = [
  {
    id: 'mock-hosted',
    displayName: 'Mock Hosted API',
    kind: 'hosted',
    requiresKey: true,
    capabilities: ['text-to-image', 'image-to-image'],
    models: [{ id: 'mock-image', name: 'Mock Image 1.0', capability: 'text-to-image' }],
    verification: 'mock',
  },
  {
    id: 'mock-local',
    displayName: 'Mock Local (ComfyUI-style)',
    kind: 'local',
    requiresKey: false,
    capabilities: ['text-to-image'],
    models: [{ id: 'sd-1.5', name: 'Stable Diffusion 1.5', capability: 'text-to-image' }],
    verification: 'mock',
  },
];

function buildProviders(keys: Record<string, MaskedKey>): ProviderInfo[] {
  return BASE.map((def) => {
    const key = keys[def.id] ?? null;
    return { ...def, key, status: def.requiresKey && key === null ? 'needs-key' : 'ready' };
  });
}

function stubApi() {
  const state = {
    keys: {} as Record<string, MaskedKey>,
    calls: [] as FetchCall[],
    testResult: { ok: true } as { ok: boolean; code?: string; message?: string },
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
      const json = (data: unknown, status = 200): Response =>
        new Response(JSON.stringify(data), {
          status,
          headers: { 'content-type': 'application/json' },
        });
      if (url === '/api/bootstrap') return json({ token: 'test-token' });
      if (url === '/api/providers') return json(buildProviders(state.keys));
      const keyMatch = /^\/api\/providers\/([^/]+)\/key$/.exec(url);
      if (keyMatch) {
        const id = decodeURIComponent(keyMatch[1] as string);
        if (method === 'POST') {
          const apiKey = (body as { apiKey: string }).apiKey;
          state.keys[id] = { providerId: id, last4: apiKey.slice(-4), updatedAt: now };
          return json(state.keys[id]);
        }
        if (method === 'DELETE') {
          delete state.keys[id];
          return new Response(null, { status: 204 });
        }
      }
      if (/^\/api\/providers\/[^/]+\/test$/.test(url)) return json(state.testResult);
      return json({ error: { code: 'NOT_FOUND', message: `Unexpected request: ${url}` } }, 404);
    }),
  );
  return state;
}

function renderPage() {
  return render(
    <ThemeProvider>
      <ProvidersPage />
    </ThemeProvider>,
  );
}

function card(name: string): HTMLElement {
  return screen.getByRole('group', { name });
}

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('ProvidersPage', () => {
  it('renders a card per provider with status badges', async () => {
    stubApi();
    renderPage();
    await screen.findByRole('heading', { name: 'Providers' });
    expect(within(card('Mock Hosted API')).getByText('Needs key')).toBeDefined();
    expect(within(card('Mock Local (ComfyUI-style)')).getByText('Ready')).toBeDefined();
    expect(
      within(card('Mock Local (ComfyUI-style)')).getByText(/no API key needed/i),
    ).toBeDefined();
  });

  it('saves a key write-only: sends the token, then shows only the last 4', async () => {
    const state = stubApi();
    renderPage();
    await screen.findByRole('heading', { name: 'Providers' });
    const hosted = card('Mock Hosted API');
    const input = (await within(hosted).findByLabelText('API key')) as HTMLInputElement;
    fireEvent.change(input, { target: { value: 'mock-super-secret-abcd' } });
    fireEvent.click(within(hosted).getByRole('button', { name: 'Save' }));

    await waitFor(() => {
      const post = state.calls.find(
        (c) => c.url === '/api/providers/mock-hosted/key' && c.method === 'POST',
      );
      expect(post?.body).toEqual({ apiKey: 'mock-super-secret-abcd' });
      expect(post?.headers['x-session-token']).toBe('test-token');
    });
    // After reload the card shows the masked value, never the plaintext key.
    await waitFor(() => {
      expect(within(card('Mock Hosted API')).getByText('••••abcd')).toBeDefined();
    });
    expect(screen.queryByText(/mock-super-secret-abcd/)).toBeNull();
    expect(input.value).toBe('');
  });

  it('tests a connection and surfaces the result', async () => {
    const state = stubApi();
    state.testResult = { ok: false, code: 'auth', message: 'Rejected key' };
    renderPage();
    await screen.findByRole('heading', { name: 'Providers' });
    const hosted = card('Mock Hosted API');
    fireEvent.click(await within(hosted).findByRole('button', { name: 'Test connection' }));
    await waitFor(() => {
      expect(
        state.calls.some((c) => c.url === '/api/providers/mock-hosted/test' && c.method === 'POST'),
      ).toBe(true);
    });
    expect(await within(card('Mock Hosted API')).findByText('Rejected key')).toBeDefined();
  });

  it('removes a key with DELETE and returns to needs-key', async () => {
    const state = stubApi();
    state.keys['mock-hosted'] = { providerId: 'mock-hosted', last4: 'abcd', updatedAt: now };
    renderPage();
    await screen.findByRole('heading', { name: 'Providers' });
    const hosted = card('Mock Hosted API');
    fireEvent.click(await within(hosted).findByRole('button', { name: 'Remove' }));
    await waitFor(() => {
      expect(
        state.calls.some(
          (c) => c.url === '/api/providers/mock-hosted/key' && c.method === 'DELETE',
        ),
      ).toBe(true);
    });
    await waitFor(() => {
      expect(within(card('Mock Hosted API')).getByText('Needs key')).toBeDefined();
    });
  });

  it('shows an error state with a retry button when loading fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(JSON.stringify({ error: { code: 'INTERNAL', message: 'vault exploded' } }), {
            status: 500,
          }),
      ),
    );
    renderPage();
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('vault exploded');
    expect(screen.getByRole('button', { name: 'Try again' })).toBeDefined();
  });
});
