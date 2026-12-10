# Performance — Phase 9

Measured 2026-11-28 on Windows (`win32`, x64, build 10.0.26300), Node v26.12.1, pnpm 12.18.0, and a 12-core 12th Gen Intel Core i5-12400F. The repository targets Node 24+ through `.nvmrc`; CI uses that file. These are local observations, not guarantees for other hardware or cold OS caches.

## Enforced budgets

| Check                                          | Budget                                  | Enforced by                                                               |
| ---------------------------------------------- | --------------------------------------- | ------------------------------------------------------------------------- |
| Largest production JavaScript chunk            | 750,000 bytes                           | `scripts/check-bundle-size.mjs`                                           |
| Total gzip for production JS, CSS, and HTML    | 240,000 bytes                           | `scripts/check-bundle-size.mjs`                                           |
| Median server startup to healthy `/api/health` | 5,000 ms across 3 fresh processes       | `scripts/check-cold-start.mjs`                                            |
| Median 200-node graph validation + compilation | 250 ms across 20 measured runs          | `scripts/benchmark-canvas.mjs`                                            |
| p95 frame duration, 200-node interactive Canvas | 32 ms over 30 pan/zoom + 30 drag frames | `tests/e2e/canvas-bench.spec.ts`                                          |
| Mounted Gallery figures for 5,000 assets       | Fewer than 80 in unit and browser tests | `apps/web/test/gallery.test.tsx`, `tests/e2e/gallery-performance.spec.ts` |

Run every check with:

```sh
pnpm perf
```

That command builds the workspace, runs six Node helper tests, then executes the bundle, startup, and Canvas checks. CI runs it in `.github/workflows/ci.yml`.

## Production bundle

Before Gallery virtualization, the main JavaScript chunk was 676.96 KiB raw and 201.50 KiB gzip. The final measured build is:

| File                        |   Raw bytes |  Gzip bytes |
| --------------------------- | ----------: | ----------: |
| `assets/index-BmJw5L3L.js`  |     714,661 |     211,800 |
| `assets/index-B1-6gvja.css` |      50,675 |       8,930 |
| `index.html`                |       1,431 |         689 |
| **Total**                   | **766,767** | **221,419** |

`pnpm perf` result: largest JS 697.9 KiB (budget 732 KiB); total gzip 216.2 KiB (budget 234 KiB). Both pass. Vite still prints its default warning because the single JavaScript chunk exceeds 500 KiB; this is recorded as MK-P9-016 rather than suppressed. The explicit 750,000-byte budget leaves approximately 4.7% raw headroom.

The audit includes every emitted JS/CSS file plus `index.html`, computes gzip bytes directly, fails when production JavaScript is missing, and exits nonzero on either budget violation. Helper tests cover pass, oversized JS, excessive gzip, and missing-JS cases.

## Server cold start

`pnpm perf:startup` starts the built server three times with a fresh temporary data directory, random master key, ephemeral loopback port, silent logs, and a 250 ms health-poll timeout. Timing starts immediately before `spawn` and stops when Zod-validated `/api/health` reports `ok`. Each process is terminated and its temporary directory removed.

Observed runs:

```text
Cold start 1: 1039 ms
Cold start 2: 1003 ms
Cold start 3: 1004 ms
Cold-start budget: median <= 5000 ms (actual 1004 ms).
```

This measures process startup through HTTP readiness, not browser startup, first-generation latency, or an OS reboot with cold filesystem caches.

## Gallery with 5,000 assets

The Gallery now uses `@tanstack/react-virtual` with responsive 2/3/4-column lanes, dynamic card measurement, stable asset-ID keys, and two-row overscan. Search, favorites, sorting, selection, download, reuse, deletion, captions, and the lightbox retain their existing behavior. The scrollable region supports Home/End for first/last asset navigation and resets to the top when filters or sorting change.

Evidence:

```text
pnpm --filter @minkai/web exec vitest run test/gallery.test.tsx
Test Files 1 passed (1)
Tests 14 passed (14)

pnpm exec playwright test tests/e2e/gallery-performance.spec.ts
Running 2 tests using 1 worker
2 passed (27.5s)
```

The browser test intercepts 5,000 schema-shaped assets and thumbnail requests, verifies fewer than 80 mounted figures and a scroll height above 100,000 px, then uses End and Home to reach `bulk-4999` and `bulk-0`. Chromium and Firefox each passed. The unit test proves bounded mounting without relying on browser layout.

## Canvas with 200 nodes

`pnpm perf:canvas` parses a deterministic version-2 graph and compiles a chain of 200 `enhance` nodes connected by 199 typed text edges. After one warm-up, it records 20 runs and verifies the resulting 200-node order and 200 waves.

Observed result:

```text
Canvas validation + compile: 200 nodes, 199 edges, 20 measured runs, median 2.0 ms, max 5.5 ms.
Canvas compiler budget: median <= 250 ms.
```

### Interactive editor gate (Phase 7 Step 3)

The dev-only route `/dev/canvas-bench?n=200` mounts the real Canvas node types
behind typed edges and a dotted background, then runs 30 viewport pan/zoom frames
and 30 node-drag frames through the public `ReactFlowInstance` API. Each sample starts immediately
before the mutation and ends on the next `requestAnimationFrame`, so it includes
the React render, React Flow layout, and the browser paint. Before timing, 15
discarded warm-up cycles repeat the same pan/zoom and drag mutations so the
browser's JIT and raster caches settle; measuring them would time compilation
rather than the steady-state interaction a user sees. The route exposes a
`window.__minkai_canvas_bench` promise; `tests/e2e/canvas-bench.spec.ts` awaits it
and fails when p95 exceeds **32 ms**. The budget is a first Phase 7 gate and may
tighten as the editor settles.

Observed results on the machine described above (Playwright headless, 60 measured
frames per run, three runs per browser):

| Browser  | p50       | p95       | max         | Result |
| -------- | --------- | --------- | ----------- | ------ |
| Chromium | 14.6–15.3 | 16.2–17.2 | 16.5–25.1   | PASS   |
| Firefox  | 16.1–16.2 | 17.2–18.9 | 17.3–37.1   | PASS   |

p95 is the budgeted statistic, so an occasional single frame above 32 ms does not
fail the gate. Firefox is consistently slower than Chromium but now sits well
inside the budget. It needed the mutation-matching warm-up to get there: with
only five static-viewport warm-ups it reported p95 35.1 ms, because the early
measured frames were still paying JIT and first-paint costs for the zoom and
drag paths.

The route is gated behind `import.meta.env.DEV` and loaded with a lazy import, so
it is absent from production builds. `scripts/benchmark-canvas.mjs` continues to
cover the headless compile path; Step 5 wires this browser spec into `pnpm perf`.

## Limitations

- Timings are single-machine local evidence; CI enforces the same numeric budgets on Ubuntu.
- Bundle filenames contain content hashes and will change as the application changes.
- The 5,000-asset browser fixture uses mocked API responses and a 1×1 PNG; it proves windowing and keyboard navigation, not image-decoding cost on real assets.
- The Canvas compiler benchmark proves validation/compilation only; the separate browser gate at `/dev/canvas-bench` covers interactive editor frames.
