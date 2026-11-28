import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawn, type ChildProcess } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createConnection } from 'node:net';
import { test as base } from '@playwright/test';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const webUrl = 'http://127.0.0.1:5174';
const apiUrl = 'http://127.0.0.1:8789';
const comfyUrl = 'http://127.0.0.1:8189';

interface ManagedService {
  process: ChildProcess;
  output: string;
}

async function waitForExit(process: ChildProcess, timeoutMs = 5000): Promise<void> {
  if (process.exitCode !== null || process.signalCode !== null) return;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      new Promise<void>((resolve) => process.once('exit', () => resolve())),
      new Promise<void>((resolve) => {
        timer = setTimeout(resolve, timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function stop(service: ManagedService | undefined): Promise<void> {
  if (!service) return;
  if (service.process.exitCode === null && service.process.signalCode === null) {
    service.process.kill('SIGTERM');
    await waitForExit(service.process);
    if (service.process.exitCode === null && service.process.signalCode === null) {
      service.process.kill('SIGKILL');
      await waitForExit(service.process);
    }
  }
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
  if (inUse)
    throw new Error(`E2E port ${port} is already in use; refusing to test another service stack.`);
}

async function waitForUrl(url: string, service: ManagedService, timeoutMs = 60000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (service.process.exitCode !== null) {
      throw new Error(`${url} exited with code ${service.process.exitCode}.\n${service.output}`);
    }
    try {
      const response = await fetch(url);
      if (response.ok) return;
    } catch {
      // A process can accept connections before its startup promise resolves.
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`${url} did not become ready within ${timeoutMs} ms.\n${service.output}`);
}

export class E2EServices {
  readonly dataDir: string;
  readonly webUrl = webUrl;
  readonly apiUrl = apiUrl;
  readonly comfyUrl = comfyUrl;
  private server: ManagedService | undefined;
  private comfy: ManagedService | undefined;
  private web: ManagedService | undefined;

  constructor(dataDir: string) {
    this.dataDir = dataDir;
  }

  private spawnManaged(
    script: string,
    args: string[],
    env: NodeJS.ProcessEnv = {},
    cwd = root,
  ): ManagedService {
    const child = spawn(process.execPath, [script, ...args], {
      cwd,
      env: { ...process.env, ...env },
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    });
    const service: ManagedService = { process: child, output: '' };
    const capture = (chunk: Buffer): void => {
      service.output = `${service.output}${chunk.toString()}`.slice(-16384);
    };
    child.stdout.on('data', capture);
    child.stderr.on('data', capture);
    return service;
  }

  async startServer(): Promise<void> {
    await assertPortFree(8789);
    this.server = this.spawnManaged(join(root, 'apps/server/dist/main.js'), [], {
      HOST: '127.0.0.1',
      PORT: '8789',
      DATA_DIR: this.dataDir,
      WEB_ORIGIN: webUrl,
      LOG_LEVEL: 'warn',
    });
    await waitForUrl(`${apiUrl}/api/health`, this.server);
  }

  private async startComfy(): Promise<void> {
    await assertPortFree(8189);
    this.comfy = this.spawnManaged(join(root, 'packages/fake-comfyui/dist/cli.js'), [
      '--port',
      '8189',
      '--step-delay',
      '250',
    ]);
    await waitForUrl(`${comfyUrl}/system_stats`, this.comfy);
  }

  private async startWeb(): Promise<void> {
    await assertPortFree(5174);
    this.web = this.spawnManaged(
      join(root, 'apps/web/node_modules/vite/bin/vite.js'),
      ['--host', '127.0.0.1', '--port', '5174', '--strictPort'],
      { MINKAI_API_ORIGIN: apiUrl },
      join(root, 'apps/web'),
    );
    await waitForUrl(webUrl, this.web);
  }

  async start(): Promise<void> {
    await this.startComfy();
    await this.startServer();
    await this.startWeb();
  }

  async killServer(): Promise<void> {
    if (!this.server) return;
    const server = this.server;
    this.server = undefined;
    if (server.process.pid === undefined) return;
    process.kill(server.process.pid, 'SIGKILL');
    await waitForExit(server.process);
  }

  async restartServer(): Promise<void> {
    await this.killServer();
    await this.startServer();
  }

  async close(): Promise<void> {
    await stop(this.web);
    await stop(this.server);
    await stop(this.comfy);
    await rm(this.dataDir, { recursive: true, force: true });
  }
}

export const test = base.extend<object, { services: E2EServices }>({
  services: [
    async ({}, use) => {
      const dataDir = await mkdtemp(join(tmpdir(), 'minkai e2e 路径-'));
      const services = new E2EServices(dataDir);
      try {
        await services.start();
        await use(services);
      } finally {
        await services.close();
      }
    },
    { scope: 'worker', timeout: 120000 },
  ],
});

export { expect } from '@playwright/test';
export type { Page } from '@playwright/test';
