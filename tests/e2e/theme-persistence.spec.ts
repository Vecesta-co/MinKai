import { expect, test } from './fixtures/services';
import { skipWelcome } from './helpers/navigation';

test('theme mode and accent survive a full reload', async ({ page, services: _services }) => {
  await skipWelcome(page);
  await page.goto('/settings');
  const main = page.locator('main');
  await main.getByRole('button', { name: 'Dark mode' }).click();
  await main.getByRole('button', { name: 'ocean accent' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-mode', 'dark');
  await expect(page.locator('html')).toHaveAttribute('data-accent', 'ocean');
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem('minkai.theme')))
    .toContain('"accent":"ocean"');

  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-mode', 'dark');
  await expect(page.locator('html')).toHaveAttribute('data-accent', 'ocean');
  await expect(main.getByRole('button', { name: 'Dark mode' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(main.getByRole('button', { name: 'ocean accent' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
});
