import { describe, expect, it } from 'vitest';
import { createCommandRunner } from '../src/hardware/runner.js';

const node = process.execPath;

describe('createCommandRunner', () => {
  it('captures stdout from a successful command', async () => {
    const run = createCommandRunner();
    const result = await run(node, ['-e', "process.stdout.write('hello')"]);
    expect(result).toEqual({ ok: true, stdout: 'hello' });
  });

  it('passes arguments as an array without shell interpretation', async () => {
    const run = createCommandRunner();
    const result = await run(node, [
      '-e',
      'process.stdout.write(process.argv[1])',
      'hello; echo injected',
    ]);
    expect(result).toEqual({ ok: true, stdout: 'hello; echo injected' });
  });

  it('returns a structured failure for a missing command', async () => {
    const run = createCommandRunner();
    const result = await run('minkai-nonexistent-command-xyz', []);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toMatch(/ENOENT/i);
  });

  it('returns a structured failure for a non-zero exit', async () => {
    const run = createCommandRunner();
    const result = await run(node, ['-e', 'process.exit(3)']);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toContain('3');
  });

  it('kills a hanging command at the timeout and never resolves late', async () => {
    const run = createCommandRunner(200);
    const started = Date.now();
    const result = await run(node, ['-e', 'setTimeout(() => {}, 10000)']);
    const elapsed = Date.now() - started;
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toMatch(/timed out after 200 ms/);
    expect(elapsed).toBeLessThan(2000);
  });

  it('rejects oversized output instead of buffering it forever', async () => {
    const run = createCommandRunner();
    const result = await run(node, ['-e', "process.stdout.write('x'.repeat(2000000))"]);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toMatch(/1 MB/);
  });
});
