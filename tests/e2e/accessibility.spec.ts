import { expect, test } from './fixtures/services';
import type { Locator, Page } from '@playwright/test';
import { skipWelcome } from './helpers/navigation';

async function tabTo(page: Page, target: Locator): Promise<void> {
  for (let index = 0; index < 100; index += 1) {
    if (await target.evaluate((element) => element === document.activeElement)) return;
    await page.keyboard.press('Tab');
  }
  await expect(target).toBeFocused();
}

async function expectFocusInside(page: Page, dialog: Locator): Promise<void> {
  for (let index = 0; index < 12; index += 1) {
    await page.keyboard.press('Tab');
    expect(await dialog.evaluate((element) => element.contains(document.activeElement))).toBe(true);
  }
  await page.keyboard.press('Shift+Tab');
  expect(await dialog.evaluate((element) => element.contains(document.activeElement))).toBe(true);
}

test('desktop keyboard walkthrough uses skip navigation and the command palette', async ({
  page,
  services: _services,
}) => {
  await skipWelcome(page);
  await page.goto('/');
  await expect(page.getByLabel('Prompt', { exact: true })).toBeVisible();

  await page.keyboard.press('Tab');
  const skip = page.getByRole('link', { name: 'Skip to content' });
  await expect(skip).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/#main$/);
  await page.keyboard.press('Tab');
  expect(await page.locator('main').evaluate((main) => main.contains(document.activeElement))).toBe(
    true,
  );

  await page.keyboard.press('ControlOrMeta+K');
  const search = page.getByPlaceholder('Type a command or search…');
  await expect(search).toBeFocused();
  await search.pressSequentially('canvas');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'No project selected' })).toBeVisible();

  const openPalette = page.getByRole('button', { name: 'Open command palette' });
  await tabTo(page, openPalette);
  await page.keyboard.press('Enter');
  await expect(search).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Command palette' })).toHaveCount(0);
  await expect(openPalette).toBeFocused();
});

test('App form and image viewer work with keyboard-only input', async ({
  page,
  services: _services,
}) => {
  const prompt = 'a copper lantern reflected in a rain puddle';
  await skipWelcome(page);
  await page.goto('/apps?app=cinematic-shot');
  const form = page.getByRole('form', { name: 'App form' });
  const scene = form.getByLabel('Scene');
  const detail = form.getByLabel('Detail');
  const seed = form.getByLabel('Seed');
  const run = form.getByRole('button', { name: 'Run App' });

  await tabTo(page, scene);
  await page.keyboard.press('ControlOrMeta+A');
  await scene.pressSequentially(prompt);
  await expect(scene).toHaveValue(prompt);
  await page.keyboard.press('Tab');
  await expect(detail).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(detail).toHaveValue('12');
  await page.keyboard.press('Shift+Tab');
  await expect(scene).toBeFocused();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await expect(seed).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(run).toBeFocused();
  await page.keyboard.press('Enter');

  await expect(page.getByRole('heading', { name: 'Run result' })).toBeVisible({ timeout: 30000 });
  await page.goto('/');
  const openImage = page.getByRole('button', { name: `Open ${prompt}`, exact: true });
  await expect(openImage).toBeVisible();
  await tabTo(page, openImage);
  await page.keyboard.press('Enter');
  const viewer = page.getByRole('dialog', { name: 'Image viewer' });
  await expect(viewer.getByRole('button', { name: 'Close', exact: true })).toBeFocused();
  await expectFocusInside(page, viewer);
  await page.keyboard.press('Escape');
  await expect(viewer).toHaveCount(0);
  await expect(openImage).toBeFocused();
});

test('first-run wizard keeps keyboard focus inside and closes with Escape', async ({
  page,
  services: _services,
}) => {
  await page.goto('/');
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('heading', { name: 'Welcome to MinKai' })).toBeVisible();
  await expect(dialog).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(dialog.getByRole('button', { name: 'Skip setup' })).toBeFocused();
  await tabTo(page, dialog.getByRole('button', { name: /Try a demo/ }));
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Your first generation' })).toBeVisible();
  await expectFocusInside(page, dialog);
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
});

test('mobile navigation traps Tab and restores focus after Escape', async ({
  page,
  services: _services,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await skipWelcome(page);
  await page.goto('/');
  const open = page.getByRole('button', { name: 'Open navigation' });
  await tabTo(page, open);
  await page.keyboard.press('Enter');
  const drawer = page.getByRole('dialog', { name: 'Navigation' });
  await expect(drawer.getByRole('button', { name: 'Close navigation' })).toBeFocused();
  await expectFocusInside(page, drawer);
  await page.keyboard.press('Escape');
  await expect(drawer).toHaveCount(0);
  await expect(open).toBeFocused();
});
