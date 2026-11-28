import { expect, test } from './fixtures/services';

test('first run generates a Demo asset and opens Studio', async ({ page, services: _services }) => {
  await page.goto('/');
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('Welcome to MinKai');
  await dialog.getByRole('button', { name: 'Try a demo' }).click();
  await expect(dialog.getByRole('heading', { name: 'Try a demo' })).toBeVisible();
  const generate = dialog.getByRole('button', { name: 'Generate', exact: true });
  await expect(generate).toBeEnabled();
  await generate.click();
  await expect(dialog.getByText('Your first generation is ready')).toBeVisible({ timeout: 30000 });
  await expect(dialog.getByRole('img')).toHaveAttribute('alt', /mountain lake/i);
  await dialog.getByRole('button', { name: 'Open Studio' }).click();
  await expect(page.getByLabel('Prompt', { exact: true })).toBeVisible();
});
