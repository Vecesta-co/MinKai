/**
 * WCAG AA contrast gate. Reads the same CSS files the app ships (no codegen),
 * checks every accent in both modes, exits non-zero on any failure so CI
 * blocks regressions. Run: pnpm contrast
 */
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkThemeContrast, type ConcreteMode } from '../src/theme/contrast';
import { buildRegistry, parseTokenPairs } from '../src/theme/parse';

const packageRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const themesDir = join(packageRoot, 'themes');
const baseCss = readFileSync(join(packageRoot, 'styles', 'base.css'), 'utf8');
const baseTokens = parseTokenPairs(baseCss);

const files = readdirSync(themesDir)
  .filter((name) => name.endsWith('.css'))
  .sort()
  .map((name) => ({
    id: name.slice(0, -'.css'.length),
    css: readFileSync(join(themesDir, name), 'utf8'),
  }));

const themes = buildRegistry(files);
const modes: ConcreteMode[] = ['light', 'dark'];
let failures = 0;

for (const theme of themes) {
  for (const mode of modes) {
    const checks = checkThemeContrast(theme, baseTokens, mode);
    for (const result of checks) {
      const status = result.pass ? 'PASS' : 'FAIL';
      const ratio = result.ratio.toFixed(2);
      console.log(
        `${status}  ${theme.id.padEnd(13)} ${mode.padEnd(5)} ${result.label.padEnd(22)} ` +
          `${ratio}:1 (min ${result.minimum}:1)  ${result.foreground} on ${result.background}`,
      );
      if (!result.pass) failures += 1;
    }
  }
}

console.log(
  `\n${themes.length} accents x ${modes.length} modes: ${failures === 0 ? 'all checks pass AA' : `${failures} check(s) below AA`}`,
);
process.exit(failures === 0 ? 0 : 1);
