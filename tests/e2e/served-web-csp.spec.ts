import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawn, type ChildProcess } from 'node:child_process';
import { createConnection } from 'node:net';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import { skipWelcome } from './helpers/navigation';

const root = fileURLToPath(new URL('../../', import.meta.url));
const apiUrl = 'http://127.0.0.1:8790';
const comfyUrl = 'http://127.0.0.1:8190';

async function waitForUrl(url: string, output: string[], timeoutMs = 60000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(url);
      if (response.ok) return;
    } catch {
      // Server may accept connections before startup completes.
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`${url} did not become ready within ${timeoutMs} ms.\n${output.join('')}`);
}

async function assertPortFree(port: number): Promise<void> {
  const inUse = await new Promise<boolean>((resolve) => {
    const socket = createConnection({ host: '127.0.0.1', port });
    socket.once('connect', () => {
      socket.destroy();
      resolve(true);
    });
    socket.once('error', () => resolve(false));
  });
  if (inUse) throw new Error(`E2E port ${port} is already in use`);
}

async function spawnManaged(
  script: string,
  args: string[],
  env: Record<string, string>,
): Promise<{ process: ChildProcess; output: string[] }> {
  const child = spawn(process.execPath, [script, ...args], {
    cwd: root,
    env: { ...process.env, ...env },
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  });
  const output: string[] = [];
  const capture = (chunk: Buffer): void => {
    output.push(chunk.toString());
    if (output.length > 100) output.shift();
  };
  child.stdout.on('data', capture);
  child.stderr.on('data', capture);
  return { process: child, output };
}

test('served-web Studio loads under CSP with zero violations', async ({ page }) => {
  const dataDir = await mkdtemp(join(tmpdir(), 'minkai-e2e-served-'));
  try {
    await assertPortFree(8790);
    await assertPortFree(8190);

    const comfy = await spawnManaged(
      join(root, 'packages/fake-comfyui/dist/cli.js'),
      ['--port', '8190', '--step-delay', '250'],
      {},
    );
    await waitForUrl(`${comfyUrl}/system_stats`, comfy.output);

    const server = await spawnManaged(join(root, 'apps/server/dist/main.js'), [], {
      HOST: '127.0.0.1',
      PORT: '8790',
      DATA_DIR: dataDir,
      WEB_ORIGIN: apiUrl,
      SERVE_WEB: '1',
      LOG_LEVEL: 'warn',
    });
    await waitForUrl(`${apiUrl}/api/health`, server.output);

    const cspViolations: string[] = [];
    page.on('console', (msg) => {
      const text = msg.text();
      if (text.includes('CSP') || text.includes('Content-Security-Policy')) {
        cspViolations.push(text);
      }
    });

    await skipWelcome(page);
    await page.goto(apiUrl);

    await expect(page.getByLabel('Model', { exact: true })).toBeVisible();
    await page.getByLabel('Model', { exact: true }).selectOption('sd-1.5');
    await page.getByLabel('Prompt', { exact: true }).fill('a lighthouse above a quiet sea');
    await page.getByLabel('Steps', { exact: true }).fill('2');
    await page.getByRole('button', { name: 'Generate', exact: true }).click();
    const generations = page.getByRole('region', { name: 'Active generations' });
    await expect(generations.getByText('Done', { exact: true })).toBeVisible({ timeout: 30000 });

    await page.getByTestId('open-in-canvas').click();
    await expect(page.getByLabel('Node Prompt')).toBeVisible();

    expect(cspViolations).toEqual([]);

    await server.process.kill();
    await comfy.process.kill();
  } finally {
    // Data dir is in the OS temp folder; leave it for the OS to clean up.
    // On Windows, libsql keeps the DB file locked briefly after process exit,
    // so unlink would fail with EBUSY.
  }
});
