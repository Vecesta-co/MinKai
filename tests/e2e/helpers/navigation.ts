import type { Page } from '../fixtures/services';

export async function skipWelcome(page: Page): Promise<void> {
  await page.addInitScript(() => localStorage.setItem('minkai:onboarding:v1', 'done'));
}
