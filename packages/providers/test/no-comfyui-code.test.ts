import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// ADR-002 gate: ComfyUI is GPL-3.0 and Python. MinKai must never bundle, copy,
// or link its code — the only coupling is its HTTP/WebSocket server API. These
// checks scan the real workspace so a future import or vendored file fails CI.

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const SKIP = new Set(['node_modules', 'dist', 'coverage', '.git', '.turbo', '.cache']);

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (SKIP.has(entry.name)) continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full));
    else out.push(full);
  }
  return out;
}

const files = ['packages', 'apps'].flatMap((dir) => walk(join(ROOT, dir)));
const sourceFiles = files.filter((file) => /\.(ts|tsx|mts|cts|js|jsx|mjs|cjs)$/.test(file));

const SPECIFIER = /(?:from|import|require)\s*\(?\s*['"]([^'"]+)['"]/g;

function specifiers(text: string): string[] {
  const out: string[] = [];
  for (const match of text.matchAll(SPECIFIER)) {
    const spec = match[1];
    if (spec !== undefined) out.push(spec);
  }
  return out;
}

// Relative paths, the web app's `@/` src alias, Node builtins and our own
// workspace packages are ours, not ComfyUI. Anything else naming "comfy" would
// be an external ComfyUI module.
function isOwn(spec: string): boolean {
  return (
    spec.startsWith('.') ||
    spec.startsWith('@/') ||
    spec.startsWith('node:') ||
    spec.startsWith('@minkai/')
  );
}

describe('ComfyUI coupling is HTTP/WebSocket only (ADR-002)', () => {
  it('bundles no Python source anywhere in the workspace', () => {
    expect(files.filter((file) => file.endsWith('.py'))).toEqual([]);
  });

  it('imports no external ComfyUI module in any source file', () => {
    const offenders: string[] = [];
    for (const file of sourceFiles) {
      for (const spec of specifiers(readFileSync(file, 'utf8'))) {
        if (!isOwn(spec) && /comfy/i.test(spec))
          offenders.push(`${relative(ROOT, file)} -> ${spec}`);
      }
    }
    expect(offenders).toEqual([]);
  });

  it('declares no ComfyUI dependency in any workspace package.json', () => {
    const offenders: string[] = [];
    for (const file of files.filter((name) => name.endsWith('package.json'))) {
      const pkg = JSON.parse(readFileSync(file, 'utf8')) as {
        dependencies?: Record<string, string>;
        devDependencies?: Record<string, string>;
      };
      const names = [
        ...Object.keys(pkg.dependencies ?? {}),
        ...Object.keys(pkg.devDependencies ?? {}),
      ];
      for (const name of names) {
        if (!name.startsWith('@minkai/') && /comfy/i.test(name))
          offenders.push(`${relative(ROOT, file)} -> ${name}`);
      }
    }
    expect(offenders).toEqual([]);
  });

  it('couples to ComfyUI only through ws (WebSocket) and zod (validation)', () => {
    const thirdParty = new Set<string>();
    for (const file of walk(join(ROOT, 'packages/providers/src/comfyui'))) {
      if (!file.endsWith('.ts')) continue;
      for (const spec of specifiers(readFileSync(file, 'utf8'))) {
        if (!isOwn(spec)) thirdParty.add(spec);
      }
    }
    // HTTP uses Node's global fetch via the shared ../http.ts module (relative).
    expect([...thirdParty].sort()).toEqual(['ws', 'zod']);
  });
});
