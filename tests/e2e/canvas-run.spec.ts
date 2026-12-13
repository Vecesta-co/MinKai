import type { APIRequestContext } from '@playwright/test';
import { z } from 'zod';
import { expect, test, type Page } from './fixtures/services';
import { jsonResponse, seededPrompt, sessionHeaders } from './helpers/api';
import { skipWelcome } from './helpers/navigation';

const projectResponseSchema = z.object({ id: z.string().min(1) });

function model(id: string, x: number, y: number) {
  return {
    id,
    type: 'model',
    position: { x, y },
    data: {
      modelId: 'sd-1.5',
      params: { width: 64, height: 64, steps: 4, guidance: 7 },
    },
  };
}

async function openProject(
  page: Page,
  request: APIRequestContext,
  name: string,
  graph: unknown,
): Promise<void> {
  const headers = await sessionHeaders(request);
  const created = await jsonResponse(
    await request.post('/api/projects', { headers, data: { name, graph } }),
    projectResponseSchema,
  );
  await skipWelcome(page);
  await page.goto(`/canvas?project=${created.id}`);
  await expect(page.getByTestId('rf__node-prompt')).toBeVisible();
}

const status = (page: Page, id: string) => page.getByTestId(`node-status-${id}`);

test('Run All drives every node queued, running, success and reports completion', async ({
  page,
  request,
  services: _services,
}) => {
  // SSE must finish the run; the 5 s fallback GET is a safety net, not the
  // normal path.
  const runPolls: string[] = [];
  page.on('request', (request) => {
    if (request.method() === 'GET' && request.url().includes('/api/canvas/runs/')) {
      runPolls.push(request.url());
    }
  });

  await openProject(page, request, 'Canvas Run All', {
    version: 2,
    nodes: [
      {
        id: 'prompt',
        type: 'prompt',
        position: { x: 0, y: 0 },
        data: { text: seededPrompt('a quiet harbor at dawn', 'canvas-run') },
      },
      model('model', 260, 0),
      { id: 'output', type: 'output', position: { x: 520, y: 0 }, data: {} },
    ],
    edges: [
      { id: 'e1', source: 'prompt', sourcePort: 'text', target: 'model', targetPort: 'prompt' },
      { id: 'e2', source: 'model', sourcePort: 'result', target: 'output', targetPort: 'image' },
    ],
  });

  const runAll = page.getByRole('button', { name: 'Run All' });
  const output = status(page, 'output');
  await runAll.click();

  // Output sits behind the generation, so it stays queued for the whole job.
  await expect(output).toHaveAttribute('data-status', 'queued');
  await expect(status(page, 'model')).toHaveAttribute('data-status', 'running');
  await expect(status(page, 'prompt')).toHaveAttribute('data-status', 'success');
  await expect(status(page, 'model')).toHaveAttribute('data-status', 'success', { timeout: 30000 });
  await expect(output).toHaveAttribute('data-status', 'success');
  await expect(page.getByTestId('run-status')).toContainText('3/3 succeeded');
  await expect(page.getByRole('button', { name: 'Cancel' })).toBeDisabled();
  expect(runPolls).toEqual([]);
});

test('Run Selected runs the selection plus its upstream nodes and skips the rest', async ({
  page,
  request,
  services: _services,
}) => {
  await openProject(page, request, 'Canvas Run Selected', {
    version: 2,
    nodes: [
      {
        id: 'prompt',
        type: 'prompt',
        position: { x: 0, y: 0 },
        data: { text: seededPrompt('a brass lantern in the rain', 'canvas-run') },
      },
      model('m1', 260, 0),
      model('m2', 260, 200),
      { id: 'out1', type: 'output', position: { x: 520, y: 0 }, data: {} },
      { id: 'out2', type: 'output', position: { x: 520, y: 200 }, data: {} },
    ],
    edges: [
      { id: 'p1', source: 'prompt', sourcePort: 'text', target: 'm1', targetPort: 'prompt' },
      { id: 'p2', source: 'prompt', sourcePort: 'text', target: 'm2', targetPort: 'prompt' },
      { id: 'o1', source: 'm1', sourcePort: 'result', target: 'out1', targetPort: 'image' },
      { id: 'o2', source: 'm2', sourcePort: 'result', target: 'out2', targetPort: 'image' },
    ],
  });

  const runSelected = page.getByRole('button', { name: 'Run Selected' });
  await expect(runSelected).toBeDisabled();
  await page.getByTestId('rf__node-m1').click();
  await expect(runSelected).toBeEnabled();
  await runSelected.click();

  await expect(status(page, 'm1')).toHaveAttribute('data-status', 'success', { timeout: 30000 });
  await expect(status(page, 'prompt')).toHaveAttribute('data-status', 'success');
  await expect(status(page, 'm2')).toHaveAttribute('data-status', 'skipped');
  await expect(status(page, 'out1')).toHaveAttribute('data-status', 'skipped');
  await expect(status(page, 'out2')).toHaveAttribute('data-status', 'skipped');
  await expect(page.getByTestId('run-status')).toContainText('2/5 succeeded');
  await expect(page.getByTestId('run-status')).toContainText('3 skipped');
});

test('Cancel stops a running graph and leaves terminal node states visible', async ({
  page,
  request,
  services: _services,
}) => {
  await openProject(page, request, 'Canvas Cancel', {
    version: 2,
    nodes: [
      {
        id: 'prompt',
        type: 'prompt',
        position: { x: 0, y: 0 },
        data: { text: seededPrompt('a glass lantern on a windowsill', 'canvas-run') },
      },
      model('model', 260, 0),
      { id: 'output', type: 'output', position: { x: 520, y: 0 }, data: {} },
    ],
    edges: [
      { id: 'e1', source: 'prompt', sourcePort: 'text', target: 'model', targetPort: 'prompt' },
      { id: 'e2', source: 'model', sourcePort: 'result', target: 'output', targetPort: 'image' },
    ],
  });

  await page.getByRole('button', { name: 'Run All' }).click();
  await expect(status(page, 'model')).toHaveAttribute('data-status', 'running', { timeout: 30000 });

  const cancel = page.getByRole('button', { name: 'Cancel' });
  await cancel.click();

  await expect(page.getByTestId('run-status')).toContainText('Run cancelled', { timeout: 30000 });
  await expect(status(page, 'model')).toHaveAttribute('data-status', /^(success|failed|canceled)$/);
  // The downstream node never started, so the server marks it canceled rather
  // than skipped: skipped is reserved for upstream-blocked nodes.
  await expect(status(page, 'output')).toHaveAttribute('data-status', 'canceled');
  await expect(page.getByTestId('run-status')).toContainText('canceled');
  await expect(cancel).toBeDisabled();
  // Statuses stay on screen after the run ends rather than auto-clearing.
  await expect(status(page, 'model')).toBeVisible();
});
