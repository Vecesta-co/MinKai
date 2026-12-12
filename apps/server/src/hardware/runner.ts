import { spawn, type ChildProcess } from 'node:child_process';

export type CommandResult = { ok: true; stdout: string } | { ok: false; reason: string };

export type CommandRunner = (command: string, args: readonly string[]) => Promise<CommandResult>;

export const PROBE_TIMEOUT_MS = 3000;
const MAX_OUTPUT_BYTES = 1_000_000;

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'unknown spawn error';
}

// Never throws and never hangs: every exit path (error, timeout, oversized
// output, non-zero exit) resolves to a structured result.
export function createCommandRunner(timeoutMs: number = PROBE_TIMEOUT_MS): CommandRunner {
  return (command, args) =>
    new Promise<CommandResult>((resolve) => {
      let child: ChildProcess;
      try {
        child = spawn(command, [...args], {
          shell: false,
          windowsHide: true,
          stdio: ['ignore', 'pipe', 'ignore'],
        });
      } catch (error) {
        resolve({ ok: false, reason: errorMessage(error) });
        return;
      }
      let settled = false;
      const finish = (result: CommandResult): void => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(result);
      };
      const timer = setTimeout(() => {
        child.kill('SIGKILL');
        finish({ ok: false, reason: `timed out after ${timeoutMs} ms` });
      }, timeoutMs);
      let stdout = '';
      let bytes = 0;
      child.on('error', (error) => finish({ ok: false, reason: errorMessage(error) }));
      child.stdout?.on('data', (chunk: Buffer) => {
        bytes += chunk.length;
        if (bytes > MAX_OUTPUT_BYTES) {
          child.kill('SIGKILL');
          finish({ ok: false, reason: 'output exceeded 1 MB limit' });
          return;
        }
        stdout += chunk.toString('utf8');
      });
      child.on('close', (code) => {
        if (code === 0) finish({ ok: true, stdout });
        else finish({ ok: false, reason: `exited with code ${code ?? 'unknown'}` });
      });
    });
}
