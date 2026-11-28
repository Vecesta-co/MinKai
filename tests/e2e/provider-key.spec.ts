import { expect, test } from './fixtures/services';
import { skipWelcome } from './helpers/navigation';

test('a provider key is write-only and testable through the real vault path', async ({
  page,
  request,
  services: _services,
}) => {
  const secret = 'mock-e2e-secret-9f4a2c';
  await skipWelcome(page);
  await page.goto('/providers');
  const card = page.getByRole('group', { name: 'Mock Hosted API' });
  await expect(card.getByText('No key configured')).toBeVisible();
  await card.getByLabel('API key', { exact: true }).fill(secret);
  await card.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(card.getByText('••••4a2c')).toBeVisible();
  await expect(card.getByLabel('Replace API key', { exact: true })).toHaveValue('');
  await card.getByRole('button', { name: 'Test connection' }).click();
  await expect(card.getByRole('status')).toHaveText('Connection OK');

  const response = await request.get('/api/providers');
  expect(response.ok()).toBe(true);
  const body = await response.text();
  expect(body).not.toContain(secret);
  expect(body).toContain('4a2c');
});
