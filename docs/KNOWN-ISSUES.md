# Known Issues — Phase 9

Defects found during the hardening campaign. Severity: **P0** blocks all use or risks data loss; **P1** is a security/reliability defect or critical-journey failure; **P2** materially affects a required gate; **P3** is a minor or documented limitation. Decisions are **fix now**, **backlog**, or **won't fix**.

| ID        | Severity | Status | Decision | Summary                                                                  |
| --------- | -------- | ------ | -------- | ------------------------------------------------------------------------ |
| MK-P9-001 | P1       | Open   | Fix now  | `HOST` accepts non-loopback bind addresses.                              |
| MK-P9-002 | P1       | Open   | Fix now  | Remote providers accept loopback/private SSRF targets.                   |
| MK-P9-003 | P2       | Fixed  | Fix now  | Vulnerable transitive `esbuild@0.18.20` (GHSA-67mh-4wv8-2f99).           |
| MK-P9-004 | P2       | Fixed  | Fix now  | Vulnerable transitive `minimatch@10.2.6` (GHSA-g3hv-75wg-m249).          |
| MK-P9-005 | P2       | Open   | Fix now  | Studio Gallery renders every asset instead of virtualizing 5,000 items.  |
| MK-P9-006 | P2       | Open   | Backlog  | Interactive Canvas editor and 200-node UI gate are missing Phase 7 work. |
| MK-P9-007 | P2       | Open   | Fix now  | Coverage thresholds and CI Playwright enforcement are absent.            |

## MK-P9-001 — Non-loopback server binding

- **Reproduce:** run `HOST=0.0.0.0 pnpm --filter @minkai/server dev`.
- **Expected:** configuration fails because MinKai must bind only `127.0.0.1`.
- **Actual:** `parseConfig` accepts the value and Fastify listens on every interface.
- **Evidence:** `apps/server/src/config.ts`, `apps/server/test/config.test.ts`.

## MK-P9-002 — Remote-provider SSRF allows internal targets

- **Reproduce:** send an authenticated `PUT /api/providers/fal/settings` with `{"baseUrl":"http://127.0.0.1:8787"}`.
- **Expected:** hosted providers reject loopback, RFC1918, and unique-local targets; only explicitly local providers may use them.
- **Actual:** the request is accepted and stored; the same applies to `10.0.0.1`, `192.168.1.1`, and `fd00::1`.
- **Evidence:** `apps/server/src/ssrf.ts`, `apps/server/src/routes/providers.ts`, `apps/server/src/providers/configured.ts`.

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
- **Actual:** `Gallery` maps every filtered item into the DOM.
- **Evidence:** `apps/web/src/components/studio/gallery.tsx`.

## MK-P9-006 — Canvas editor/performance gate is absent

- **Reproduce:** open `/canvas` and attempt to add, connect, or edit nodes.
- **Expected:** Phase 7's interactive editor supports graph authoring and a measured 200-node workflow.
- **Actual:** the route renders an empty state; only graph compilation and server execution APIs exist.
- **Decision:** backlog to the existing Phase 7 carry-over. Phase 9 will test graph execution through APIs/Apps and report the UI gate as not met rather than claim it passed.
- **Evidence:** `apps/web/src/pages/canvas.tsx`, `docs/ARCHITECTURE.md`.

## MK-P9-007 — Coverage and browser CI gates are absent

- **Reproduce:** inspect the Phase 8 `vitest.config.ts`, project configs, and `.github/workflows/ci.yml`.
- **Expected:** server/shared/providers/catalog/workflows/web coverage thresholds are enforced and Chromium plus Firefox run the critical journeys in CI.
- **Actual:** Vitest has no coverage thresholds and CI runs only `pnpm check`.
- **Evidence:** `vitest.config.ts`, `.github/workflows/ci.yml`.
