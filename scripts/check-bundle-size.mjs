import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { gzipSync } from 'node:zlib';

// Route-based splitting (MK-P9-016) moved the Canvas editor, Apps, Library and
// the settings surfaces out of the entry chunk. The measured build now has a
// 433,687-byte largest chunk and 328,122 bytes of total gzip. Total gzip is
// essentially flat because every lazy chunk carries its own compression framing,
// so the meaningful tightening is the largest chunk: 480,000 bytes leaves ~10.7%
// headroom. Total gzip is held below the temporary Step 5 rebaseline at 345,000
// bytes (~5% headroom over the measured output).
export const BUNDLE_BUDGETS = Object.freeze({
  largestJavaScriptBytes: 480_000,
  totalGzipBytes: 345_000,
});

export function auditBundle(files, budgets = BUNDLE_BUDGETS) {
  const violations = [];
  const javascript = files.filter((file) => file.kind === 'js');
  if (javascript.length === 0) violations.push('No production JavaScript assets were found.');
  for (const file of javascript) {
    if (file.bytes > budgets.largestJavaScriptBytes) {
      violations.push(
        `${file.name} is ${file.bytes} bytes; the JavaScript chunk budget is ${budgets.largestJavaScriptBytes}.`,
      );
    }
  }
  const totalGzipBytes = files.reduce((total, file) => total + file.gzipBytes, 0);
  if (totalGzipBytes > budgets.totalGzipBytes) {
    violations.push(
      `Total gzip size is ${totalGzipBytes} bytes; the budget is ${budgets.totalGzipBytes}.`,
    );
  }
  return { violations, totalGzipBytes };
}

async function readBundle() {
  const dist = fileURLToPath(new URL('../apps/web/dist/', import.meta.url));
  const assetsDir = join(dist, 'assets');
  const entries = await readdir(assetsDir, { withFileTypes: true });
  const paths = entries
    .filter((entry) => entry.isFile() && /\.(?:js|css)$/.test(entry.name))
    .map((entry) => join(assetsDir, entry.name));
  paths.push(join(dist, 'index.html'));
  return Promise.all(
    paths.map(async (path) => {
      const bytes = await readFile(path);
      const name = path.slice(dist.length);
      const kind = name.endsWith('.js') ? 'js' : name.endsWith('.css') ? 'css' : 'html';
      return { name, kind, bytes: bytes.length, gzipBytes: gzipSync(bytes).length };
    }),
  );
}

async function main() {
  const files = await readBundle();
  const { violations, totalGzipBytes } = auditBundle(files);
  for (const file of files) {
    console.log(
      `${file.name}: ${(file.bytes / 1024).toFixed(1)} KiB raw, ${(file.gzipBytes / 1024).toFixed(1)} KiB gzip`,
    );
  }
  console.log(
    `Bundle budgets: largest JS <= ${(BUNDLE_BUDGETS.largestJavaScriptBytes / 1024).toFixed(0)} KiB; total gzip <= ${(BUNDLE_BUDGETS.totalGzipBytes / 1024).toFixed(0)} KiB (actual ${(totalGzipBytes / 1024).toFixed(1)} KiB).`,
  );
  if (violations.length > 0) {
    for (const violation of violations) console.error(violation);
    throw new Error(`${violations.length} bundle budget violation(s).`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : 'Bundle audit failed.');
    process.exitCode = 1;
  });
}
