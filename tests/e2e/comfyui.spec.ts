import { expect, test } from './fixtures/services';
import { skipWelcome } from './helpers/navigation';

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
  await expect(
    generations.getByRole('img', { name: 'a lighthouse above a quiet sea' }),
  ).toBeVisible();
});
