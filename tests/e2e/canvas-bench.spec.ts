import { z } from 'zod';
import { expect, test } from './fixtures/services';
import { skipWelcome } from './helpers/navigation';

// Mirrors BENCH_P95_BUDGET_MS in apps/web/src/components/canvas/bench/bench-runner.ts.
const P95_BUDGET_MS = 32;

const resultSchema = z.object({
  nodeCount: z.number().int().positive(),
  edgeCount: z.number().int().nonnegative(),
  panCycles: z.number().int().positive(),
  dragCycles: z.number().int().positive(),
  frames: z.number().int().positive(),
  p50: z.number().nonnegative(),
  p95: z.number().nonnegative(),
  max: z.number().nonnegative(),
});

test('200-node interactive Canvas keeps p95 frames inside the 32 ms gate', async ({
  page,
  services: _services,
}) => {
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));

  await skipWelcome(page);
  await page.goto('/dev/canvas-bench?n=200');
  await expect(
    page.getByRole('heading', { name: 'Interactive Canvas benchmark' }),
  ).toBeVisible();

  await page.waitForFunction(() => {
    const scope = window as unknown as { __minkai_canvas_bench?: Promise<unknown> };
    return scope.__minkai_canvas_bench !== undefined;
  });

  const raw = await page.evaluate(async () => {
    const scope = window as unknown as { __minkai_canvas_bench?: Promise<unknown> };
    if (!scope.__minkai_canvas_bench) throw new Error('Canvas benchmark did not start.');
    return scope.__minkai_canvas_bench;
  });
  const result = resultSchema.parse(raw);

  console.log(
    `Canvas benchmark: ${result.nodeCount} nodes, ${result.edgeCount} edges, ` +
      `${result.frames} frames, p50 ${result.p50} ms, p95 ${result.p95} ms, max ${result.max} ms.`,
  );

  expect(pageErrors).toEqual([]);
  expect(result.nodeCount).toBe(200);
  expect(result.frames).toBe(result.panCycles + result.dragCycles);
  expect(result.p95).toBeLessThanOrEqual(P95_BUDGET_MS);
});
