import { expect, test } from './fixtures/services';
import { assetsForJob, jobs, pollJson } from './helpers/api';
import { skipWelcome } from './helpers/navigation';
import { z } from 'zod';

const jobSchema = z.object({
  id: z.string(),
  status: z.enum(['queued', 'running', 'succeeded', 'failed', 'canceled']),
  input: z.record(z.string(), z.unknown()),
});

test('SIGKILL and restart recover every queued job without duplicates', async ({
  page,
  request,
  services,
}) => {
  const prompt = 'recover this interrupted harbor batch';
  await skipWelcome(page);
  await page.goto('/');
  await page.getByLabel('Model', { exact: true }).selectOption('sd-1.5');
  await expect(page.getByLabel('Steps', { exact: true })).toBeVisible();
  await page.getByLabel('Prompt', { exact: true }).fill(prompt);
  for (let index = 0; index < 3; index += 1) {
    await page.getByRole('button', { name: 'Increase batch count' }).click();
  }
  await page.getByRole('button', { name: 'Generate 4', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Active generations' })).toBeVisible();

  await expect
    .poll(async () => (await jobs(request)).filter((job) => job.input.prompt === prompt).length)
    .toBe(4);
  const before = (await jobs(request)).filter((job) => job.input.prompt === prompt);
  expect(before).toHaveLength(4);
  expect(before.some((job) => job.status === 'queued' || job.status === 'running')).toBe(true);
  await services.killServer();
  await services.restartServer();
  await page.reload();
  await expect(page.getByLabel('Prompt', { exact: true })).toBeVisible();

  const recovered = await pollJson(
    () => request.get('/api/jobs?limit=200'),
    z.array(jobSchema),
    (items) =>
      items.filter((job) => job.input.prompt === prompt).every((job) => job.status === 'succeeded'),
  );
  const matching = recovered.filter((job) => job.input.prompt === prompt);
  expect(matching).toHaveLength(4);
  expect(new Set(matching.map((job) => job.id)).size).toBe(4);
  for (const job of matching) {
    expect(await assetsForJob(request, job.id)).toHaveLength(1);
  }
});
