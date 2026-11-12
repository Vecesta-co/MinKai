// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeEach, describe, expect, it } from 'vitest';

const webRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const html = readFileSync(join(webRoot, 'index.html'), 'utf8');
const bootstrapMatch = /<script data-theme-bootstrap>([\s\S]*?)<\/script>/.exec(html);

function runBootstrap(): void {
  if (!bootstrapMatch?.[1]) throw new Error('bootstrap script not found in index.html');
  new Function(bootstrapMatch[1])();
}

describe('pre-paint theme bootstrap (the actual inline script)', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute('data-mode');
    document.documentElement.removeAttribute('data-accent');
  });

  it('lives in <head> before any module script so it runs before first paint', () => {
    const head = /<head>([\s\S]*?)<\/head>/.exec(html)?.[1] ?? '';
    expect(head).toContain('data-theme-bootstrap');
    const bootstrapIndex = html.indexOf('data-theme-bootstrap');
    const moduleIndex = html.indexOf('type="module"');
    expect(bootstrapIndex).toBeGreaterThan(-1);
    expect(bootstrapIndex).toBeLessThan(moduleIndex);
  });

  it('defaults to system + minkai-green with empty storage', () => {
    runBootstrap();
    expect(document.documentElement.getAttribute('data-mode')).toBe('system');
    expect(document.documentElement.getAttribute('data-accent')).toBe('minkai-green');
  });

  it('applies the saved mode and accent synchronously', () => {
    localStorage.setItem('minkai.theme', '{"mode":"dark","accent":"violet"}');
    runBootstrap();
    expect(document.documentElement.getAttribute('data-mode')).toBe('dark');
    expect(document.documentElement.getAttribute('data-accent')).toBe('violet');
  });

  it('survives corrupted storage', () => {
    localStorage.setItem('minkai.theme', '{oops');
    runBootstrap();
    expect(document.documentElement.getAttribute('data-mode')).toBe('system');
    expect(document.documentElement.getAttribute('data-accent')).toBe('minkai-green');
  });

  it('ignores an invalid mode but keeps a valid accent', () => {
    localStorage.setItem('minkai.theme', '{"mode":"neon","accent":"pink"}');
    runBootstrap();
    expect(document.documentElement.getAttribute('data-mode')).toBe('system');
    expect(document.documentElement.getAttribute('data-accent')).toBe('pink');
  });

  it('rejects accent values that are not safe slugs', () => {
    localStorage.setItem(
      'minkai.theme',
      '{"mode":"light","accent":"\\" onload=\\"alert(1)"}',
    );
    runBootstrap();
    expect(document.documentElement.getAttribute('data-accent')).toBe('minkai-green');
  });
});