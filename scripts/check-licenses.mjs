import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { z } from 'zod';

const packageSchema = z.object({
  name: z.string().min(1),
  versions: z.array(z.string().min(1)).min(1),
  license: z.string().min(1),
});

const inventorySchema = z.record(z.string().min(1), z.array(packageSchema).min(1));

const permissiveLicenses = new Set([
  'MIT',
  'Apache-2.0',
  'Apache-2.0 OR MIT',
  'BSD-2-Clause',
  'BSD-3-Clause',
  'ISC',
  '(MIT OR CC0-1.0)',
]);

// Existing transitive/test-only exceptions are reviewed in ADR-015. New packages
// and license changes fail closed rather than inheriting an exception by scope.
const exceptions = [
  { name: '@img/sharp-libvips-darwin-arm64', license: 'LGPL-3.0-or-later' },
  { name: '@img/sharp-libvips-darwin-x64', license: 'LGPL-3.0-or-later' },
  { name: '@img/sharp-libvips-linux-arm', license: 'LGPL-3.0-or-later' },
  { name: '@img/sharp-libvips-linux-arm64', license: 'LGPL-3.0-or-later' },
  { name: '@img/sharp-libvips-linux-ppc64', license: 'LGPL-3.0-or-later' },
  { name: '@img/sharp-libvips-linux-riscv64', license: 'LGPL-3.0-or-later' },
  { name: '@img/sharp-libvips-linux-s390x', license: 'LGPL-3.0-or-later' },
  { name: '@img/sharp-libvips-linux-x64', license: 'LGPL-3.0-or-later' },
  { name: '@img/sharp-libvips-linuxmusl-arm64', license: 'LGPL-3.0-or-later' },
  { name: '@img/sharp-libvips-linuxmusl-x64', license: 'LGPL-3.0-or-later' },
  { name: '@img/sharp-win32-x64', license: 'Apache-2.0 AND LGPL-3.0-or-later' },
  { name: '@isaacs/nonrecursive-glob-match', license: 'BlueOak-1.0.0' },
  { name: 'axe-core', license: 'MPL-2.0' },
  { name: 'lightningcss', license: 'MPL-2.0' },
  { name: 'lightningcss-android-arm64', license: 'MPL-2.0' },
  { name: 'lightningcss-darwin-arm64', license: 'MPL-2.0' },
  { name: 'lightningcss-darwin-x64', license: 'MPL-2.0' },
  { name: 'lightningcss-freebsd-x64', license: 'MPL-2.0' },
  { name: 'lightningcss-linux-arm-gnueabihf', license: 'MPL-2.0' },
  { name: 'lightningcss-linux-arm64-gnu', license: 'MPL-2.0' },
  { name: 'lightningcss-linux-arm64-musl', license: 'MPL-2.0' },
  { name: 'lightningcss-linux-x64-gnu', license: 'MPL-2.0' },
  { name: 'lightningcss-linux-x64-musl', license: 'MPL-2.0' },
  { name: 'lightningcss-win32-arm64-msvc', license: 'MPL-2.0' },
  { name: 'lightningcss-win32-x64-msvc', license: 'MPL-2.0' },
  { name: 'lru-cache', license: 'BlueOak-1.0.0' },
  { name: 'minimatch', license: 'BlueOak-1.0.0' },
  { name: 'tslib', license: '0BSD' },
];

export function auditLicenseInventory(input) {
  const inventory = inventorySchema.parse(input);
  const violations = [];
  const approvedExceptions = [];
  let packageCount = 0;

  for (const [license, packages] of Object.entries(inventory)) {
    for (const pkg of packages) {
      packageCount += 1;
      if (permissiveLicenses.has(license)) continue;
      const approved = exceptions.some(
        (entry) => entry.name === pkg.name && entry.license === license,
      );
      if (approved) {
        approvedExceptions.push({ name: pkg.name, versions: pkg.versions, license });
      } else {
        violations.push({ name: pkg.name, versions: pkg.versions, license });
      }
    }
  }

  return { packageCount, violations, approvedExceptions };
}

function readInventory() {
  const pnpm = process.env.npm_execpath;
  if (!pnpm)
    throw new Error(
      'Run the license audit through pnpm so the package-manager executable is available.',
    );
  const stdout = execFileSync(pnpm, ['licenses', 'list', '--recursive', '--json'], {
    encoding: 'utf8',
    maxBuffer: 16 * 1024 * 1024,
    windowsHide: true,
    env: { ...process.env, NO_COLOR: '1' },
  });
  return JSON.parse(stdout);
}

function main() {
  const result = auditLicenseInventory(readInventory());
  console.log(
    `License audit: ${result.packageCount} packages, ${result.approvedExceptions.length} approved exceptions.`,
  );
  if (result.violations.length > 0) {
    for (const violation of result.violations) {
      console.error(`${violation.name}@${violation.versions.join(',')}: ${violation.license}`);
    }
    throw new Error(
      `${result.violations.length} package license(s) are not permissive or approved in ADR-015.`,
    );
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    main();
  } catch (error) {
    console.error(error instanceof Error ? error.message : 'License audit failed.');
    process.exitCode = 1;
  }
}
