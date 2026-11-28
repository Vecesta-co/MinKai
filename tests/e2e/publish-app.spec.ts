import { expect, test } from './fixtures/services';
import { skipWelcome } from './helpers/navigation';

test('Studio publishes a portable App and its generated form runs successfully', async ({
  page,
  services: _services,
}) => {
  await skipWelcome(page);
  await page.goto('/');
  await page.getByLabel('Model', { exact: true }).selectOption('sd-1.5');
  await expect(page.getByLabel('Steps', { exact: true })).toBeVisible();
  await page.getByLabel('Prompt', { exact: true }).fill('a paper lantern beside a rainy window');
  await page.getByRole('button', { name: 'Publish', exact: true }).click();
  await page.getByLabel('App name').fill('Rainy Window App');
  await page.getByLabel('Description').fill('An original browser-test App.');
  await page.getByRole('checkbox', { name: /Steps/ }).check();
  await page.getByRole('button', { name: 'Publish App', exact: true }).click();

  await expect(page).toHaveURL(/\/apps\?app=/);
  await expect(page.getByRole('heading', { name: 'Rainy Window App' })).toBeVisible();
  const form = page.getByRole('form', { name: 'App form' });
  await form.getByLabel('Scene').fill('a golden lantern beside a rainy window');
  await form.getByLabel('Steps').fill('2');
  await form.getByRole('button', { name: 'Run App' }).click();
  const resultHeading = page.getByRole('heading', { name: 'Run result' });
  await expect(resultHeading).toBeVisible({ timeout: 30000 });
  const result = resultHeading.locator('..').locator('..');
  await expect(result.getByText('succeeded', { exact: true }).first()).toBeVisible();
  await expect(
    result.getByRole('img', { name: 'a golden lantern beside a rainy window' }),
  ).toBeVisible();
});
