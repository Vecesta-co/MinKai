import assert from 'node:assert/strict';
import test from 'node:test';
import { auditBundle, BUNDLE_BUDGETS } from './check-bundle-size.mjs';
import { median } from './check-cold-start.mjs';
import { createBenchmarkGraph } from './benchmark-canvas.mjs';

test('bundle audit accepts assets inside both budgets', () => {
  const largest = Math.floor(BUNDLE_BUDGETS.largestJavaScriptBytes / 2);
  const gzip = Math.floor(BUNDLE_BUDGETS.totalGzipBytes / 2);
  const result = auditBundle([
    { name: 'index.js', kind: 'js', bytes: largest, gzipBytes: gzip },
    { name: 'index.css', kind: 'css', bytes: 50_000, gzipBytes: 10_000 },
  ]);
  assert.deepEqual(result.violations, []);
  assert.equal(result.totalGzipBytes, gzip + 10_000);
});

test('bundle audit rejects an oversized JavaScript chunk', () => {
  const result = auditBundle([
    {
      name: 'index.js',
      kind: 'js',
      bytes: BUNDLE_BUDGETS.largestJavaScriptBytes + 1,
      gzipBytes: 100,
    },
  ]);
  assert.match(result.violations[0], /JavaScript chunk budget/);
});

test('bundle audit rejects excessive total gzip size', () => {
  const result = auditBundle([
    {
      name: 'index.js',
      kind: 'js',
      bytes: 100,
      gzipBytes: BUNDLE_BUDGETS.totalGzipBytes + 1,
    },
  ]);
  assert.match(result.violations[0], /Total gzip size/);
});

test('bundle audit fails when production JavaScript is missing', () => {
  const result = auditBundle([{ name: 'index.css', kind: 'css', bytes: 100, gzipBytes: 50 }]);
  assert.match(result.violations[0], /No production JavaScript/);
});

test('cold-start median handles odd and even samples', () => {
  assert.equal(median([300, 100, 200]), 200);
  assert.equal(median([400, 100, 300, 200]), 250);
  assert.throws(() => median([]), /empty list/);
});

test('Canvas benchmark fixture is a 200-node typed chain', () => {
  const graph = createBenchmarkGraph();
  assert.equal(graph.nodes.length, 200);
  assert.equal(graph.edges.length, 199);
  assert.equal(graph.nodes[0].type, 'enhance');
  assert.equal(graph.edges[0].sourcePort, 'text');
  assert.equal(graph.edges[0].targetPort, 'text');
});
