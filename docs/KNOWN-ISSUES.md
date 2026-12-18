# MinKai - Known Issues

> Defects and documented limitations found during the hardening campaign, with severity and resolution status.

Part of MinKai - by Vansh Dhawan / Vecesta.co. Licensed under Apache-2.0.

Defects found during the hardening campaign. Severity: **P0** blocks all use or risks data loss; **P1** is a security/reliability defect or critical-journey failure; **P2** materially affects a required gate; **P3** is a minor or documented limitation. Decisions are **fix now**, **backlog**, or **won't fix**.

| Severity  |  Found |  Fixed |  Open |
| --------- | -----: | -----: | ----: |
| P0        |      0 |      0 |     0 |
| P1        |      3 |      3 |     0 |
| P2        |     14 |     14 |     0 |
| P3        |      3 |      3 |     0 |
| **Total** | **20** | **20** | **0** |

All recorded defects are closed. There are no open P0/P1 defects.

| ID        | Severity | Status | Decision | Summary                                                                    |
| --------- | -------- | ------ | -------- | -------------------------------------------------------------------------- |
| MK-P9-001 | P1       | Fixed  | Fix now  | `HOST` accepted non-loopback bind addresses.                               |
| MK-P9-002 | P1       | Fixed  | Fix now  | Remote providers accepted loopback/private SSRF targets.                   |
| MK-P9-003 | P2       | Fixed  | Fix now  | Vulnerable transitive `esbuild@0.18.20` (GHSA-67mh-4wv8-2f99).             |
| MK-P9-004 | P2       | Fixed  | Fix now  | Vulnerable transitive `minimatch@10.2.6` (GHSA-g3hv-75wg-m249).            |
| MK-P9-005 | P2       | Fixed  | Fix now  | Studio Gallery mounted every asset instead of virtualizing 5,000 items.    |
| MK-P9-006 | P2       | Closed | Fix now  | Interactive Canvas editor and 200-node UI gate shipped in Phase 7.         |
| MK-P9-007 | P2       | Fixed  | Fix now  | Coverage thresholds and CI Playwright enforcement were absent.             |
| MK-P9-008 | P2       | Fixed  | Fix now  | Studio test raced model reconciliation under coverage.                     |
| MK-P9-009 | P2       | Fixed  | Fix now  | Hosted uploads/downloads ignored external cancellation signals.            |
| MK-P9-010 | P2       | Fixed  | Fix now  | Parallel Vitest workers made a spawned CLI test flaky on OneDrive/Windows. |
| MK-P9-011 | P1       | Fixed  | Fix now  | Crash/retry after asset insert could duplicate a job's output rows.        |
| MK-P9-012 | P2       | Fixed  | Fix now  | Windows soak kill path produced invalid SIGKILL evidence.                  |
| MK-P9-013 | P2       | Fixed  | Fix now  | `pnpm check` redundantly rebuilt outputs and hit OneDrive file locks.      |
| MK-P9-014 | P2       | Fixed  | Fix now  | Settings card headings skipped from `h1` to `h3`.                          |
| MK-P9-015 | P2       | Fixed  | Fix now  | Custom dialogs and the command palette lost or leaked keyboard focus.      |
| MK-P9-016 | P3       | Closed | Fix now  | Route splitting shrank the largest chunk to 423.5 KiB.                     |
| MK-P9-017 | P3       | Fixed  | Fix now  | The bundle audit dropped the first path character on Windows.              |
| MK-P9-018 | P2       | Fixed  | Fix now  | A CRLF checkout made the generated catalog barrel appear stale.            |
| MK-P9-019 | P2       | Fixed  | Fix now  | Catalog initialization discarded a prompt entered during loading.          |
| MK-P9-020 | P3       | Closed | Fix now  | Repository-wide Prettier drift corrected and gated in CI.                  |

## MK-P9-001 — Non-loopback server binding

- **Reproduce:** run `HOST=0.0.0.0 pnpm --filter @minkai/server dev`.
- **Expected:** configuration fails because MinKai must bind only `127.0.0.1`.
- **Actual before fix:** `parseConfig` accepted the value and Fastify listened on every interface.
- **Resolution:** `HOST` now accepts only literal `127.0.0.1` or `::1`; hostnames and wildcard/private addresses fail configuration before listening.
- **Evidence:** `apps/server/test/config.test.ts` covers both loopback literals and rejects empty, hostname, wildcard, private, and unspecified hosts.
- **Evidence:** `apps/server/src/config.ts`, `apps/server/test/config.test.ts`.

## MK-P9-002 — Remote-provider SSRF allows internal targets

- **Reproduce:** send an authenticated `PUT /api/providers/fal/settings` with `{"baseUrl":"http://127.0.0.1:8787"}`.
- **Expected:** hosted providers reject loopback, RFC1918, and unique-local targets; only explicitly local providers may use them.
- **Actual before fix:** the request was accepted and stored; the same applied to `10.0.0.1`, `192.168.1.1`, and `fd00::1`.
- **Resolution:** URL validation now defaults to a public-only remote policy. Provider settings, provider tests, configured-provider creation, and job-engine construction select the stricter policy for hosted providers while explicitly local providers retain LAN access. Provider HTTP, upload, and download requests refuse redirects by default.
- **Evidence:** `apps/server/test/ssrf.test.ts`, `apps/server/test/providers-api.test.ts`, `apps/server/test/jobs-engine-settings.test.ts`, and `packages/providers/test/http.test.ts`; the complete test-linked checklist is `docs/SECURITY.md`.
- **Gate:** `pnpm check` passed with 91 test files and 789 tests.

## MK-P9-003 — Vulnerable esbuild transitive dependency

- **Reproduce:** on the Phase 8 tree, run `pnpm audit --json`.
- **Expected:** no known moderate-or-higher advisories.
- **Actual:** `drizzle-kit > @esbuild-kit/esm-loader > @esbuild-kit/core-utils > esbuild@0.18.20` triggers GHSA-67mh-4wv8-2f99.
- **Resolution:** scope `@esbuild-kit/core-utils>esbuild` to patched `0.25.12`; rerun audit, migration/build checks, and the full suite.
- **Evidence:** `pnpm audit --json` after remediation reports zero vulnerabilities at every severity.

## MK-P9-004 — Vulnerable minimatch transitive dependency

- **Reproduce:** on the Phase 8 tree, run `pnpm audit --json`.
- **Expected:** no known moderate-or-higher advisories.
- **Actual:** `minimatch@10.2.6` triggers GHSA-g3hv-75wg-m249 through ESLint/typeScript-eslint and the unused runtime `shadcn` CLI.
- **Resolution:** remove the unused runtime CLI and CSS import; converge affected ranges to `minimatch@11.0.1`; rerun lint, build, tests, and audit.
- **Evidence:** `pnpm audit --json` after remediation reports zero vulnerabilities at every severity.

## MK-P9-005 — Gallery is not virtualized

- **Reproduce:** load Studio with 5,000 persisted assets.
- **Expected:** only a viewport-sized window of asset cards is mounted, with stable keyboard access to the full result set.
- **Actual before fix:** `Gallery` mapped every filtered item into the DOM.
- **Resolution:** render the responsive grid through `@tanstack/react-virtual`, keep asset IDs as stable keys, dynamically measure card heights, and reset scrolling when filters or sorting change. Home/End move the scroll region to the first/last asset without mounting the full result set.
- **Evidence:** `apps/web/test/gallery.test.tsx` mounts fewer than 80 figures for 5,000 assets (14 Gallery tests passed). `tests/e2e/gallery-performance.spec.ts` proves fewer than 80 figures, a scroll height above 100,000 px, and working Home/End navigation in Chromium and Firefox (2 passed).
- **Evidence:** `apps/web/src/components/studio/virtual-gallery-grid.tsx`, `apps/web/src/components/studio/gallery.tsx`, and `docs/PERFORMANCE.md`.

## MK-P9-006 — Canvas editor/performance gate is absent

- **Status:** CLOSED in Phase 7 (tag `phase-7`).
- **Reproduce:** open `/canvas?project=<id>` and add, connect, edit, run, and save nodes.
- **Expected:** the interactive editor supports graph authoring and a measured 200-node workflow.
- **Actual before Phase 7:** the route rendered an empty state; only graph compilation and server execution APIs existed.
- **Resolution:** Phase 7 shipped the interactive `@xyflow/react` editor (undo/redo, clipboard, multi-select, snapping, minimap, shortcuts, autosave), project create/open/duplicate/delete plus validated JSON import/export, the server run integration with per-node status, and the Studio "Open in Canvas" bridge. The measured 200-node gate now lives in `tests/e2e/canvas-bench.spec.ts` and `scripts/benchmark-canvas.mjs`, which `pnpm perf` runs for Chromium and Firefox.
- **Evidence:** the gate and methodology are recorded in [PERFORMANCE.md](PERFORMANCE.md). Phase 7 commits span `36be907..HEAD` and are tagged `phase-7`.

## MK-P9-007 — Coverage and browser CI gates are absent

- **Reproduce:** inspect the Phase 8 `vitest.config.ts`, project configs, and `.github/workflows/ci.yml`.
- **Expected:** server/shared/providers/catalog/workflows/web coverage thresholds are enforced and Chromium plus Firefox run the critical journeys in CI.
- **Actual:** Vitest has no coverage thresholds and CI runs only `pnpm check`.
- **Resolution:** run each package from its own root so V8 measures `src` only, excluding built `dist` files and test helpers; enforce line floors in each package config. Add a Playwright worker fixture with fresh temporary data, real built server/Vite processes, and fake ComfyUI; run all eight critical journeys on Chromium and Firefox. CI installs both browsers and enforces `pnpm test:e2e`. The Canvas journey proves API graph compilation/execution, not interactive authoring (MK-P9-006).
- **Source-only baseline:** server 91.96% (floor 80%), web 83.27% (60%), shared 96.06% (85%), providers 89.71% (85%), catalog 100% (85%), workflows 92.85% (85%).
- **Risk-first gaps addressed:** provider HTTP transport (63.29% baseline) now covers malformed bodies, 429/auth mapping, external cancellation, truncated downloads, and stalled streams; reference upload/drop handling (24.32%/25% baseline) now covers restore, upload success/failure, MIME rejection, drag/drop, and removal. Higgsfield signed-upload branches and server setup helpers remain the largest line-coverage gaps; branch coverage is reported but is not a Phase 9 floor.
- **Verified coverage:** server 92.2% (floor 80%), web 85.29% (60%), shared 96.06% (85%), providers 93.38% (85%), catalog 100% (85%), workflows 92.85% (85%). Every source-only line gate passes.
- **Evidence:** `pnpm test:coverage`, the six package `vitest.config.ts` files, `packages/providers/test/http.test.ts`, `apps/web/test/use-studio-reference.test.tsx`, and `apps/web/test/reference-dropzone.test.tsx`. Browser evidence: `pnpm exec playwright test --project=chromium` (8 passed) and `pnpm exec playwright test --project=firefox` (8 passed); enforcement is in `.github/workflows/ci.yml`.

## MK-P9-008 — Studio test races model reconciliation

- **Reproduce:** run `pnpm test:coverage` with V8 instrumentation before the fix.
- **Expected:** the test enters a prompt only after Studio has reconciled its selected model.
- **Actual:** the test could type before the reconciliation effect completed; the effect then restored the empty default prompt and Generate remained disabled.
- **Resolution:** wait for the Model selector to hold `sd-1.5` before typing, then assert the actual Generate precondition.
- **Evidence:** `apps/web/test/studio.test.tsx`.

## MK-P9-009 — Hosted transfers ignore external cancellation

- **Reproduce:** start `uploadBytes` or `requestBytes` with an `AbortSignal`, then abort the caller while fetch is pending.
- **Expected:** the signal aborts the internal request controller and the operation rejects with `canceled`.
- **Actual:** neither function subscribed to the external signal, so the request continued until its own timeout or completion.
- **Resolution:** wire external abort into both controllers, honor pre-aborted signals, and remove listeners in `finally`; add cancellation regressions for uploads and downloads.
- **Evidence:** `packages/providers/src/http.ts`, `packages/providers/test/http.test.ts`.

## MK-P9-010 — Spawned CLI test flakes under parallel Windows workers

- **Reproduce:** run `pnpm check` from a OneDrive-backed Windows workspace with parallel Vitest workers; observed 2026-11-28.
- **Expected:** every suite run is deterministic and completes without filesystem-dependent startup failures.
- **Actual:** one run passed 767/768 tests; `vault-rotate-cli.test.ts` failed while its child Node process read Zod's package manifest with `ERR_INVALID_PACKAGE_CONFIG: resource busy or locked`.
- **Resolution:** serialize Vitest test files (`maxWorkers: 1`) so spawned CLI tests do not contend with other workers for OneDrive-backed dependency manifests; verify the targeted CLI test and the full gate.
- **Evidence:** `vitest.config.ts`, `apps/server/test/vault-rotate-cli.test.ts`, and the full `pnpm check` result.

## MK-P9-011 — Non-atomic job completion duplicates assets

- **Reproduce:** let a provider finish, then fail or kill the process after `AssetStore.insert` inserts its row but before the job is marked `succeeded`; restart and let the job retry.
- **Expected:** asset rows and the terminal job status commit atomically, so recovery produces exactly one output row per job.
- **Actual before fix:** the asset insert committed independently; recovery re-ran the job and inserted a second row linked to the same job.
- **Resolution:** prepare content-addressed files and thumbnails before opening a transaction, then insert all result asset rows and update the job to `succeeded` in one short SQLite transaction. Files may remain after a rollback, but they are safely reused and never create duplicate database rows.
- **Evidence:** `apps/server/src/jobs/engine.ts`, `apps/server/src/assets/store.ts`, the crash-window regression in `apps/server/test/jobs-engine-lifecycle.test.ts`, and the 500-job file-backed SIGKILL soak in `apps/server/test/jobs-soak.test.ts`.

## MK-P9-012 — Windows soak termination had invalid signal evidence

- **Reproduce:** run the 500-job soak on Windows and terminate its child with raw `process.kill(pid, 'SIGKILL')`.
- **Expected:** the exit event proves `SIGKILL`, and the surrounding test workers remain stable.
- **Actual:** Windows reported `signalCode: null` and `killed: false`; one full-gate run also had a later SSE worker exit with native code `0xC0000005`.
- **Resolution:** use `ChildProcess.kill('SIGKILL')`, await the exit event, and assert `signalCode === 'SIGKILL'` on every platform; the targeted soak, complete server suite, and full `pnpm check` then pass.
- **Evidence:** `apps/server/test/jobs-soak.test.ts` and the exact gate results recorded in the Phase 9 report.

## MK-P9-013 — Full gate rebuilds packages into locked OneDrive files

- **Reproduce:** run `pnpm check` repeatedly from the OneDrive-backed Windows workspace; observed 2026-11-28.
- **Expected:** the gate builds each package once and proceeds directly to tests after typechecking.
- **Actual:** `typecheck` built the packages, then the `test` script immediately rebuilt the same `dist` files; TypeScript failed with `TS5033: EBUSY: resource busy or locked` for `packages/fake-comfyui/dist/nodes.d.ts`.
- **Resolution:** keep standalone `pnpm test` self-contained, but have `pnpm check` invoke Vitest directly after its successful typecheck build; the full gate passes without the redundant writes.
- **Evidence:** `package.json` and the final `pnpm check` result.

## MK-P9-014 — Settings headings skip a level

- **Reproduce:** load `/settings` and run the routed axe check in `apps/web/test/axe.test.tsx`.
- **Expected:** card headings follow the shell's `h1` with `h2` headings.
- **Actual:** `CardTitle` rendered `Appearance` and `Getting started` as `h3`, producing axe's moderate `heading-order` violation.
- **Resolution:** render the two Settings section headings as styled `h2` elements without changing their visual design.
- **Evidence:** `apps/web/src/pages/settings.tsx` and the `/settings` case in `apps/web/test/axe.test.tsx`.

## MK-P9-015 — Modal keyboard focus escapes or is not restored

- **Reproduce:** use only Tab/Shift+Tab in the welcome wizard, mobile navigation, or image viewer; open the command palette from its header button and press Escape.
- **Expected:** modal dialogs contain forward/reverse keyboard focus, Escape closes them, and focus returns to the invoking control when one exists.
- **Actual:** custom dialogs allowed Tab into the page behind them; the image viewer and command palette did not reliably restore focus after closing.
- **Resolution:** add a shared Tab/Shift+Tab boundary handler to the custom dialogs, capture and restore prior focus for the palette, wizard, and image viewer, and retain the drawer's existing trigger restoration.
- **Evidence:** `apps/web/src/lib/focus-trap.ts`, `apps/web/src/components/app-shell.tsx`, `apps/web/src/components/onboarding/welcome-wizard.tsx`, `apps/web/src/components/studio/lightbox.tsx`, and `tests/e2e/accessibility.spec.ts` on Chromium and Firefox.

## MK-P9-016 - Production JavaScript shipped as one oversized chunk

- **Status:** CLOSED by route-based code splitting after `phase-7`.
- **Reproduce:** run `pnpm build` on the `phase-7` tag.
- **Expected:** the entry chunk stays small, heavy surfaces load on navigation, and an explicit budget guards the largest chunk.
- **Actual before the fix:** one 997,580-byte JavaScript chunk (306,945 gzip) held Studio, Canvas, Apps, Library, settings, and the `@xyflow/react` editor. The temporary Step 5 rebaseline raised the ceiling to 1,100,000 raw / 350,000 gzip instead of reducing the chunk.
- **Resolution:** `apps/web/src/App.tsx` lazy-loads every top-level route except Studio, with one themed Suspense fallback inside the shell. The Canvas editor now lives in its own `canvas-*.js` chunk; the dev bench remains DEV-only. The largest JavaScript chunk is 433,687 bytes raw / 132,074 gzip, the total is 328,122 bytes gzip, and Vite's 500 KiB warning no longer appears. The audit ceiling is now 480,000 raw / 345,000 total gzip.
- **Evidence:** the chunk table and methodology are in [PERFORMANCE.md](PERFORMANCE.md); `scripts/check-bundle-size.mjs` and `scripts/performance.test.mjs` enforce the budget; `pnpm perf` and `pnpm test:e2e` pass.

## MK-P9-017 — Bundle audit truncates Windows paths

- **Reproduce:** run `pnpm perf:bundle` on Windows before the fix.
- **Expected:** each reported filename starts with `assets/` or `index.html`.
- **Actual:** slicing after `dist.length + 1` removed the separator and the first path character, producing names such as `ssets/...` and `ndex.html`.
- **Resolution:** slice at `dist.length`; the stored directory URL already ends with a platform separator.
- **Evidence:** `scripts/check-bundle-size.mjs` and the successful Windows `pnpm perf` run recorded in `docs/PERFORMANCE.md`.

## MK-P9-018 — CRLF checkout fails the catalog freshness gate

- **Reproduce:** clone the repository on Windows with Git's default `core.autocrlf=true`, install with `pnpm install --frozen-lockfile`, then run `pnpm check` from a path containing spaces and Unicode.
- **Expected:** the generated catalog barrel passes `catalog:check` regardless of checkout line endings.
- **Actual before fix:** Git checked the LF-generated barrel out as CRLF, the generator emitted LF, and the exact string comparison reported `Catalog barrel is stale` even though no model content differed.
- **Resolution:** normalize CRLF to LF only for the freshness comparison, keep that comparison pure, and test both CRLF acceptance and rejection of missing/changed content.
- **Evidence:** `packages/catalog/scripts/catalog.ts`, `packages/catalog/test/models.test.ts`, and a fresh-clone `pnpm check` from `MinKai Phase9 路径`.

## MK-P9-019 — Catalog initialization discards in-progress Studio input

- **Reproduce:** open Studio and enter a prompt after the form appears but before the initial catalog reconciliation selects a model; under instrumentation this occurred during the final Phase 9 `pnpm check` run.
- **Expected:** choosing the first available model populates model parameters without clearing the prompt or other fields the user already entered.
- **Actual before fix:** initialization replaced the entire settings object with model defaults, clearing the prompt and disabling Generate/Save; the preset test then could not find the opened form.
- **Resolution:** initialize through the same field-preserving merge used for model/mode changes, wait for model reconciliation in the preset UI test, and add a deterministic deferred-catalog hook regression.
- **Evidence:** `apps/web/src/lib/use-studio.ts`, `apps/web/test/use-studio.test.tsx`, and `apps/web/test/studio.test.tsx`.

## MK-P9-020 - Repository-wide Prettier check fails on existing files

- **Status:** CLOSED.
- **Reproduce:** run `pnpm format:check` before commit `b66cae0`.
- **Expected:** the repository formatting command succeeds and is enforced as part of the quality gate.
- **Actual before the fix:** Prettier reported drift in 338 files (the issue's 306 had grown with later Phase 7 work), including source, tests, prompts, and JSON fixtures. No file was generated or a lockfile.
- **Resolution:** formatting drift corrected, no semantic changes; `pnpm format:check` is now a CI gate. The sweep used the unchanged `.prettierrc.json`, touched no lockfile or generated artifact, and left `.prettierignore` unchanged. The dedicated `Formatting (prettier)` job in `.github/workflows/ci.yml` runs on `ubuntu-latest` so the LF-based check is not affected by Windows checkout line endings.
- **Evidence:** `pnpm format` commit `b66cae0` (338 files, wrapping and final newlines only), `pnpm format:check`, `pnpm check`, `pnpm test:e2e`, and the CI job in `.github/workflows/ci.yml`.
