import { z } from 'zod';
import { expect, test } from './fixtures/services';
import { jsonResponse, sessionHeaders } from './helpers/api';
import { skipWelcome } from './helpers/navigation';

// The e2e process only resolves Playwright and zod from the root, so this is a
// narrow read model of the fields the test asserts rather than the shared type.
const projectResponseSchema = z.object({
  id: z.string().min(1),
  revision: z.number().int().nonnegative(),
  graph: z
    .object({
      nodes: z.array(
        z.object({
          id: z.string().min(1),
          position: z.object({ x: z.number(), y: z.number() }),
        }),
      ),
    })
    .nullable(),
});

const GRAPH = {
  version: 2,
  nodes: [
    { id: 'prompt', type: 'prompt', position: { x: 0, y: 0 }, data: { text: 'harbor at dawn' } },
    { id: 'model', type: 'model', position: { x: 260, y: 0 }, data: { modelId: 'sd-1.5' } },
    { id: 'output', type: 'output', position: { x: 520, y: 0 }, data: {} },
  ],
  edges: [
    { id: 'e1', source: 'prompt', sourcePort: 'text', target: 'model', targetPort: 'prompt' },
    { id: 'e2', source: 'model', sourcePort: 'result', target: 'output', targetPort: 'image' },
  ],
};

test('edits a project graph, saves it, and reopens the persisted state', async ({
  page,
  request,
  services: _services,
}) => {
  const headers = await sessionHeaders(request);
  const created = await jsonResponse(
    await request.post('/api/projects', { headers, data: { name: 'Canvas E2E', graph: GRAPH } }),
    projectResponseSchema,
  );

  await skipWelcome(page);
  await page.goto('/library');
  await page.getByRole('button', { name: 'Open in Canvas' }).click();

  await expect(page).toHaveURL(new RegExp(`/canvas\\?project=${created.id}`));
  const node = page.getByTestId('rf__node-prompt');
  await expect(node).toBeVisible();
  await expect(page.getByLabel('Node Prompt')).toContainText('harbor at dawn');

  const box = await node.boundingBox();
  if (!box) throw new Error('Prompt node has no bounding box');
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 160, box.y + box.height / 2 + 96, { steps: 12 });
  await page.mouse.up();

  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Project saved.')).toBeVisible();

  const saved = await jsonResponse(
    await request.get(`/api/projects/${created.id}`),
    projectResponseSchema,
  );
  expect(saved.revision).toBe(1);
  const savedPrompt = saved.graph?.nodes.find((entry) => entry.id === 'prompt');
  if (!savedPrompt) throw new Error('Saved graph has no prompt node');
  expect(savedPrompt.position).not.toEqual({ x: 0, y: 0 });

  await page.goto('/library');
  await page.getByRole('button', { name: 'Open in Canvas' }).click();
  const reopened = page.getByTestId('rf__node-prompt');
  await expect(reopened).toBeVisible();
  const style = await reopened.getAttribute('style');
  const translated = style?.match(/translate\(([-\d.]+)px,\s*([-\d.]+)px\)/);
  if (!translated) throw new Error(`Reopened node has no transform: ${String(style)}`);
  // React Flow rounds the inline transform to three decimals, so compare with a
  // small tolerance instead of string equality.
  expect(Number(translated[1])).toBeCloseTo(savedPrompt.position.x, 1);
  expect(Number(translated[2])).toBeCloseTo(savedPrompt.position.y, 1);
});
