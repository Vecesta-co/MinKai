import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { SiApi } from '../src/hardware/generic.js';
import type { CommandResult, CommandRunner } from '../src/hardware/runner.js';

export function fixture(name: string): string {
  return readFileSync(
    fileURLToPath(new URL(`./fixtures/hardware/${name}`, import.meta.url)),
    'utf8',
  );
}

type SiData = {
  cpu: Awaited<ReturnType<SiApi['cpu']>>;
  mem: Awaited<ReturnType<SiApi['mem']>>;
  graphics: Awaited<ReturnType<SiApi['graphics']>>;
  osInfo: Awaited<ReturnType<SiApi['osInfo']>>;
  fsSize: Awaited<ReturnType<SiApi['fsSize']>>;
};

export function fakeSi(fixtureName: string): SiApi {
  const data = JSON.parse(fixture(fixtureName)) as SiData;
  return {
    cpu: async () => data.cpu,
    mem: async () => data.mem,
    graphics: async () => data.graphics,
    osInfo: async () => data.osInfo,
    fsSize: async () => data.fsSize,
  };
}

export function fakeRunner(responses: Record<string, CommandResult>): CommandRunner {
  return async (command) => responses[command] ?? { ok: false, reason: `spawn ${command} ENOENT` };
}

export function ok(stdout: string): CommandResult {
  return { ok: true, stdout };
}
