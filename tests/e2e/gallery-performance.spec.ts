import { expect, test } from './fixtures/services';
import { skipWelcome } from './helpers/navigation';

const pixel = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64',
);

test('Gallery mounts a bounded window for 5,000 assets and remains keyboard-scrollable', async ({
  page,
  services: _services,
}) => {
  test.setTimeout(60_000);
  const assets = Array.from({ length: 5_000 }, (_, index) => ({
    id: `bulk-${index}`,
    projectId: null,
    jobId: `job-${index}`,
    kind: 'image',
    mimeType: 'image/png',
    path: `assets/bulk/${index}.png`,
    bytes: pixel.length,
    width: 1,
    height: 1,
    durationMs: null,
    favorite: false,
    createdAt: '2026-11-28T00:00:00.000Z',
  }));
  await page.route('**/api/assets', (route) => route.fulfill({ json: assets }));
  await page.route('**/api/assets/*/thumbnail', (route) =>
    route.fulfill({ contentType: 'image/png', body: pixel }),
  );
  await skipWelcome(page);
  await page.goto('/');

  const gallery = page.getByRole('region', { name: 'Gallery images' });
  await expect(gallery).toBeVisible();
  await expect(gallery.locator('[data-asset-id="bulk-0"]')).toBeVisible();
  expect(await gallery.locator('figure').count()).toBeLessThan(80);
  expect(await gallery.evaluate((element) => element.scrollHeight)).toBeGreaterThan(100_000);

  await gallery.focus();
  await page.keyboard.press('End');
  await expect(gallery.locator('[data-asset-id="bulk-4999"]')).toBeVisible();
  expect(await gallery.locator('figure').count()).toBeLessThan(80);

  await page.keyboard.press('Home');
  await expect(gallery.locator('[data-asset-id="bulk-0"]')).toBeVisible();
});
