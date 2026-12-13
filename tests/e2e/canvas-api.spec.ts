import { expect, test } from './fixtures/services';
import { runCanvas, seededPrompt } from './helpers/api';
import { skipWelcome } from './helpers/navigation';

const PROMPT = seededPrompt('a quiet harbor at dawn', 'canvas-api');

const graph = {
  version: 2,
  nodes: [
    {
      id: 'prompt',
      type: 'prompt',
      position: { x: 0, y: 0 },
      data: { text: PROMPT },
    },
    {
      id: 'generate',
      type: 'model',
      position: { x: 260, y: 0 },
      data: { modelId: 'sd-1.5', params: { width: 64, height: 64, steps: 4, guidance: 7 } },
    },
    { id: 'output', type: 'output', position: { x: 520, y: 0 }, data: {} },
  ],
  edges: [
    {
      id: 'prompt-text',
      source: 'prompt',
      sourcePort: 'text',
      target: 'generate',
      targetPort: 'prompt',
    },
    {
      id: 'generate-image',
      source: 'generate',
      sourcePort: 'result',
      target: 'output',
      targetPort: 'image',
    },
  ],
};

test('a typed Canvas graph compiles and runs through the job engine API', async ({
  page,
  request,
  services: _services,
}) => {
  await skipWelcome(page);
  await page.goto('/canvas');
  await expect(page.getByRole('heading', { name: 'No project selected' })).toBeVisible();

  const result = await runCanvas(request, graph);
  expect(result.status).toBe('succeeded');
  expect(result.statuses).toEqual({
    prompt: 'succeeded',
    generate: 'succeeded',
    output: 'succeeded',
  });
  expect(result.values.output?.assetIds).toHaveLength(1);
  expect(result.errors).toEqual({});
});
