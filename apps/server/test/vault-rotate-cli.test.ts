import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { resolveMasterKey } from '../src/vault/master-key.js';

const serverRoot = fileURLToPath(new URL('..', import.meta.url));
const rotateScript = join(serverRoot, 'src', 'scripts', 'rotate-master-key.ts');
const fixtureScript = join(serverRoot, 'test', 'fixtures', 'vault-fixture.ts');

let dir: string | undefined;

afterEach(() => {
  if (dir) rmSync(dir, { recursive: true, force: true });
  dir = undefined;
});

// All file-DB access happens in child processes: Windows libsql keeps file
// handles until exit, which would otherwise block temp-dir cleanup.
function run(script: string, args: string[], env: Record<string, string> = {}): string {
  return execFileSync(process.execPath, ['--import', 'tsx', script, ...args], {
    cwd: serverRoot,
    env: {
      ...process.env,
      DATA_DIR: dir ?? '',
      LOG_LEVEL: 'silent',
      MINKAI_MASTER_KEY: '',
      ...env,
    },
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}

describe('vault:rotate command', () => {
  it('rotates the file key, keeps a backup, and re-encrypts stored keys', () => {
    dir = mkdtempSync(join(tmpdir(), 'minkai rotate 路径-'));
    const secret = 'sk-live-rotate-me-4321';
    run(fixtureScript, ['seed'], { VAULT_PROVIDER: 'mock-hosted', VAULT_KEY: secret });
    const oldKeyHex = readFileSync(join(dir, 'master.key'), 'utf8');

    const stdout = run(rotateScript, []);
    expect(stdout).toContain('Rotated 1 provider key(s)');

    const newKeyHex = readFileSync(join(dir, 'master.key'), 'utf8');
    expect(newKeyHex).not.toBe(oldKeyHex);
    expect(existsSync(join(dir, 'master.key.bak'))).toBe(true);
    expect(readFileSync(join(dir, 'master.key.bak'), 'utf8')).toBe(oldKeyHex);
    expect(existsSync(join(dir, 'master.key.new'))).toBe(false);

    const readBack = JSON.parse(
      run(fixtureScript, ['read'], { VAULT_PROVIDER: 'mock-hosted' }),
    ) as {
      value: string;
      last4: string;
    };
    expect(readBack.value).toBe(secret);
    expect(readBack.last4).toBe('4321');
  }, 40000);

  it('refuses to rotate when MINKAI_MASTER_KEY is set', () => {
    dir = mkdtempSync(join(tmpdir(), 'minkai rotate 路径-'));
    resolveMasterKey(dir);
    expect(() => run(rotateScript, [], { MINKAI_MASTER_KEY: 'ab'.repeat(32) })).toThrow(
      /Refusing to rotate/,
    );
  }, 40000);
});
