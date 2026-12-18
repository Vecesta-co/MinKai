import assert from 'node:assert/strict';
import test from 'node:test';
import { z } from 'zod';
import { auditLicenseInventory } from './check-licenses.mjs';

function packageEntry(name, license, version = '1.0.0') {
  return { name, versions: [version], license };
}

test('accepts the project permissive license allowlist', () => {
  const result = auditLicenseInventory({
    MIT: [packageEntry('mit-package', 'MIT')],
    'Apache-2.0': [packageEntry('apache-package', 'Apache-2.0')],
    'Apache-2.0 OR MIT': [packageEntry('dual-permissive-package', 'Apache-2.0 OR MIT')],
    'BSD-3-Clause': [packageEntry('bsd-package', 'BSD-3-Clause')],
    ISC: [packageEntry('isc-package', 'ISC')],
    '(MIT OR CC0-1.0)': [packageEntry('dual-license-package', '(MIT OR CC0-1.0)')],
  });
  assert.equal(result.packageCount, 6);
  assert.deepEqual(result.violations, []);
});

test('rejects GPL and unapproved copyleft packages', () => {
  const result = auditLicenseInventory({
    'GPL-3.0': [packageEntry('gpl-package', 'GPL-3.0')],
    'MPL-2.0': [packageEntry('new-mpl-package', 'MPL-2.0')],
  });
  assert.deepEqual(
    result.violations.map((entry) => entry.name),
    ['gpl-package', 'new-mpl-package'],
  );
});

test('accepts only the exact documented package and license exception', () => {
  const accepted = auditLicenseInventory({
    'MPL-2.0': [packageEntry('axe-core', 'MPL-2.0', '4.14.0')],
  });
  assert.equal(accepted.approvedExceptions.length, 1);
  assert.deepEqual(accepted.violations, []);

  const changedLicense = auditLicenseInventory({
    'MPL-2.0': [packageEntry('new-mpl-package', 'MPL-2.0')],
  });
  assert.equal(changedLicense.violations.length, 1);
});

test('accepts Linux platform variants of the sharp-libvips and lightningcss exceptions', () => {
  const result = auditLicenseInventory({
    'LGPL-3.0-or-later': [
      packageEntry('@img/sharp-libvips-linux-x64', 'LGPL-3.0-or-later', '1.3.4'),
    ],
    'MPL-2.0': [packageEntry('lightningcss-linux-x64-gnu', 'MPL-2.0', '1.33.0')],
  });
  assert.equal(result.approvedExceptions.length, 2);
  assert.deepEqual(
    result.approvedExceptions.map((entry) => entry.name),
    ['@img/sharp-libvips-linux-x64', 'lightningcss-linux-x64-gnu'],
  );
  assert.deepEqual(result.violations, []);
});

test('rejects unknown, missing, and malformed license inventory at the boundary', () => {
  const unknown = auditLicenseInventory({ UNKNOWN: [packageEntry('mystery-package', 'UNKNOWN')] });
  assert.equal(unknown.violations[0]?.license, 'UNKNOWN');
  assert.throws(() => auditLicenseInventory({ MIT: [{ name: 'broken-package' }] }), z.ZodError);
  assert.throws(() => auditLicenseInventory([]), z.ZodError);
});
