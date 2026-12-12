// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ThemeProvider } from '@minkai/ui';
import { PromptEnhancer } from '../src/components/studio/prompt-enhancer';
import { stubDomApis } from './dom-setup';

stubDomApis();

const RESULT = {
  original: 'a cat',
  enhanced: 'a majestic cat sitting in cinematic light',
  model: 'llama3',
};

interface FetchCall {
  url: string;
  method: string;
  body: unknown;
  headers: Record<string, string>;
}

function stubApi(response: { status?: number; body: unknown }) {
  const state = { calls: [] as FetchCall[] };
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
      if (url === '/api/llm/enhance') return json(response.body, response.status ?? 200);
      return json({ error: { code: 'NOT_FOUND', message: `Unexpected request: ${url}` } }, 404);
    }),
  );
  return state;
}

function renderEnhancer(prompt: string, onAccept = vi.fn()) {
  render(
    <ThemeProvider>
      <PromptEnhancer prompt={prompt} mode="image" onAccept={onAccept} />
    </ThemeProvider>,
  );
  return onAccept;
}

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('PromptEnhancer', () => {
  it('shows a before/after view and accepts the enhanced prompt', async () => {
    const state = stubApi({ body: RESULT });
    const onAccept = renderEnhancer('a cat');
    fireEvent.click(screen.getByRole('button', { name: 'Enhance prompt' }));
    const region = await screen.findByRole('region', { name: 'Enhanced prompt' });
    expect(within(region).getByText('a cat')).toBeDefined();
    expect(within(region).getByText('a majestic cat sitting in cinematic light')).toBeDefined();
    await waitFor(() => {
      const post = state.calls.find((c) => c.url === '/api/llm/enhance' && c.method === 'POST');
      expect(post?.body).toEqual({ prompt: 'a cat', mode: 'image' });
      expect(post?.headers['x-session-token']).toBe('test-token');
    });
    fireEvent.click(within(region).getByRole('button', { name: 'Use enhanced' }));
    expect(onAccept).toHaveBeenCalledWith('a majestic cat sitting in cinematic light');
  });

  it('keeps the original without accepting when dismissed', async () => {
    stubApi({ body: RESULT });
    const onAccept = renderEnhancer('a cat');
    fireEvent.click(screen.getByRole('button', { name: 'Enhance prompt' }));
    const region = await screen.findByRole('region', { name: 'Enhanced prompt' });
    fireEvent.click(within(region).getByRole('button', { name: 'Keep original' }));
    expect(onAccept).not.toHaveBeenCalled();
    expect(screen.queryByRole('region', { name: 'Enhanced prompt' })).toBeNull();
  });

  it('disables the action for an empty prompt and never calls the API', async () => {
    const state = stubApi({ body: RESULT });
    renderEnhancer('   ');
    expect(
      (screen.getByRole('button', { name: 'Enhance prompt' }) as HTMLButtonElement).disabled,
    ).toBe(true);
    expect(state.calls.some((c) => c.url === '/api/llm/enhance')).toBe(false);
  });

  it('surfaces a plain-language error when the helper fails', async () => {
    stubApi({
      status: 400,
      body: { error: { code: 'invalid-input', message: 'No model configured' } },
    });
    renderEnhancer('a cat');
    fireEvent.click(screen.getByRole('button', { name: 'Enhance prompt' }));
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('No model configured');
  });
});
