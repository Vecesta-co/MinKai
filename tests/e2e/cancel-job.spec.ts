import { expect, test } from './fixtures/services';
import { skipWelcome } from './helpers/navigation';

test('an active Studio job can be canceled and remains canceled', async ({
  page,
  services: _services,
}) => {
  await skipWelcome(page);
  await page.goto('/');
  await page.getByLabel('Model', { exact: true }).selectOption('sd-1.5');
  await expect(page.getByLabel('Steps', { exact: true })).toBeVisible();
  await page.getByLabel('Prompt', { exact: true }).fill('a slow-moving cloud over the ocean');
  await page.getByRole('button', { name: 'Generate', exact: true }).click();
  const generations = page.getByRole('region', { name: 'Active generations' });
  await generations.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(generations.getByText('Canceled', { exact: true })).toBeVisible();
  await expect(generations.getByRole('button', { name: 'Cancel', exact: true })).toHaveCount(0);
});
