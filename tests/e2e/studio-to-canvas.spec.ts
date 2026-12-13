import { z } from 'zod';
import { expect, test } from './fixtures/services';
import { jsonResponse, seededPrompt, sessionHeaders } from './helpers/api';
import { skipWelcome } from './helpers/navigation';

const projectDocumentSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  revision: z.number().int().nonnegative(),
  graph: z.object({
    version: z.literal(2),
    nodes: z.array(
      z.object({
        id: z.string().min(1),
        type: z.string().min(1),
        data: z.record(z.string(), z.unknown()),
      }),
    ),
    edges: z.array(
      z.object({
        id: z.string().min(1),
        source: z.string().min(1),
        sourcePort: z.string().min(1),
        target: z.string().min(1),
        targetPort: z.string().min(1),
      }),
    ),
  }),
});

test('Studio opens a runnable project in Canvas, runs it and saves', async ({
  page,
  request,
  services: _services,
}) => {
  const puts: string[] = [];
  page.on('request', (req) => {
    if (req.method() === 'PUT' && req.url().includes('/api/projects/')) puts.push(req.url());
  });

  await skipWelcome(page);
  await page.goto('/');

  const model = page.getByLabel('Model');
  await expect(model).toBeVisible();
  await model.selectOption('sd-1.5');

  await page
    .locator('#studio-prompt')
    .fill(seededPrompt('a quiet harbor at dawn', 'studio-to-canvas'));
  await page.locator('#studio-seed').fill('42');
  await page
    .getByRole('group', { name: 'Aspect ratio' })
    .getByRole('button', { name: '16:9' })
    .click();

  await page.getByTestId('open-in-canvas').click();

  await expect(page).toHaveURL(/\/canvas\?project=/);
  const projectId = new URL(page.url()).searchParams.get('project');
  expect(projectId, 'Open in Canvas must navigate with a project id').toBeTruthy();

  // The editor renders the converted graph. React Flow exposes one test id per
  // node and per edge, so the shape is asserted the same way a user sees it.
  await expect(page.getByTestId('rf__node-studio-prompt')).toBeVisible();
  await expect(page.getByTestId('rf__node-studio-model')).toBeVisible();
  await expect(page.getByTestId('rf__node-studio-output')).toBeVisible();
  await expect(page.getByTestId('rf__edge-studio-prompt->studio-model')).toBeVisible();
  await expect(page.getByTestId('rf__edge-studio-model->studio-output')).toBeVisible();

  // The persisted document is authoritative for ids, edges and params.
  const headers = await sessionHeaders(request);
  const project = await jsonResponse(
    await request.get(`/api/projects/${projectId}`, { headers }),
    projectDocumentSchema,
  );
  expect(project.name).toMatch(/^sd-1\.5 · \d{4}-\d{2}-\d{2} \d{2}:\d{2}$/);
  expect(project.graph.nodes.map((node) => node.type).sort()).toEqual([
    'model',
    'output',
    'prompt',
  ]);
  const promptNode = project.graph.nodes.find((node) => node.type === 'prompt');
  expect(promptNode?.data.text).toBe(seededPrompt('a quiet harbor at dawn', 'studio-to-canvas'));
  const modelNode = project.graph.nodes.find((node) => node.type === 'model');
  expect(modelNode?.data.modelId).toBe('sd-1.5');
  expect(modelNode?.data.output).toBe('image');
  expect(modelNode?.data.seed).toBe(42);
  expect(modelNode?.data.params).toMatchObject({ steps: 20, guidance: 7.5 });
  const params = modelNode?.data.params as Record<string, unknown>;
  expect(typeof params.width).toBe('number');
  expect(typeof params.height).toBe('number');

  expect(
    project.graph.edges
      .map((edge) => `${edge.source}:${edge.sourcePort}->${edge.target}:${edge.targetPort}`)
      .sort(),
  ).toEqual([
    'studio-model:result->studio-output:image',
    'studio-prompt:text->studio-model:prompt',
  ]);

  // Creation must not autosave: the project stays clean at revision 0 until the
  // user edits or explicitly saves.
  expect(project.revision).toBe(0);
  expect(puts).toHaveLength(0);

  await page.getByTestId('run-all').click();
  await expect(page.getByTestId('node-status-studio-model')).toHaveAttribute(
    'data-status',
    'success',
    { timeout: 30000 },
  );
  await expect(page.getByTestId('node-status-studio-output')).toHaveAttribute(
    'data-status',
    'success',
  );
  await expect(page.getByTestId('run-status')).toContainText('3/3 succeeded');

  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Project saved.')).toBeVisible();
  await expect.poll(() => puts.length).toBe(1);
  await expect(page.getByText('revision 1', { exact: true })).toBeVisible();
});
