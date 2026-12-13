import { expect, test } from './fixtures/services';
import { skipWelcome } from './helpers/navigation';

// 1x1 transparent PNG: enough for the upload path and the preview.
const REFERENCE_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

test('local ComfyUI settings connect and generate through the fake HTTP/WebSocket server', async ({
  page,
  services,
}) => {
  await skipWelcome(page);
  await page.goto('/providers');
  const panel = page.getByRole('region', { name: 'Local ComfyUI' });
  await panel.getByLabel('Base URL').fill(services.comfyUrl);
  await panel.getByRole('button', { name: 'Save settings' }).click();
  await panel.getByRole('button', { name: 'Check connection' }).click();
  await expect(panel.getByText('Connected', { exact: true })).toBeVisible();
  await expect(panel.getByText('Nodes', { exact: true })).toBeVisible();

  await page.goto('/');
  await page.getByLabel('Model', { exact: true }).selectOption('comfyui-sd15-t2i');
  await page.getByLabel('Prompt', { exact: true }).fill('a lighthouse above a quiet sea');
  await page.getByLabel('Steps', { exact: true }).fill('2');
  await page.getByRole('button', { name: 'Generate', exact: true }).click();
  const generations = page.getByRole('region', { name: 'Active generations' });
  await expect(generations.getByText('Done', { exact: true })).toBeVisible({ timeout: 30000 });
});

test('Anima + SnapRef runs in Studio with a reference image', async ({ page, services }) => {
  await skipWelcome(page);
  await page.goto('/providers');
  const panel = page.getByRole('region', { name: 'Local ComfyUI' });
  await panel.getByLabel('Base URL').fill(services.comfyUrl);
  await panel.getByRole('button', { name: 'Save settings' }).click();
  await panel.getByRole('button', { name: 'Check connection' }).click();
  await expect(panel.getByText('Connected', { exact: true })).toBeVisible();
  const readiness = panel.getByLabel('Starter template readiness');
  await expect(readiness.getByText('Anima Base v1 + SnapRef (non-commercial)')).toBeVisible();
  await expect(readiness.locator('li', { hasText: 'Anima Base v1' })).toContainText('Ready');

  await page.goto('/');
  await page.getByLabel('Model', { exact: true }).selectOption('anima-snapref-local');
  await page.getByLabel('Prompt', { exact: true }).fill('1girl, red coat, city street at night');
  await page.getByLabel('Steps', { exact: true }).fill('2');
  await page
    .getByLabel('Upload reference image')
    .setInputFiles({ name: 'reference.png', mimeType: 'image/png', buffer: REFERENCE_PNG });
  await expect(page.getByText('Reference attached')).toBeVisible();

  await page.getByRole('button', { name: 'Generate', exact: true }).click();
  const generations = page.getByRole('region', { name: 'Active generations' });
  await expect(generations.getByText('Done', { exact: true })).toBeVisible({ timeout: 30000 });
});
