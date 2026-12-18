# MinKai - Cross-Platform and Path Portability

> CI matrix, path portability checks, and manual verification status across Linux, macOS, and Windows.

Part of MinKai - by Vansh Dhawan / Vecesta.co. Licensed under Apache-2.0.

Phase 9 requires clean-clone checks on Linux, macOS, and Windows plus a manual pass for paths containing spaces and Unicode. This document separates configured CI, locally observed evidence, and steps that still require a human operator.

## CI matrix

`.github/workflows/ci.yml` checks out a clean copy on each pull request and push to `main`, installs with `pnpm install --frozen-lockfile`, and runs `pnpm check`:

| OS      | Runner           | Automated gate |
| ------- | ---------------- | -------------- |
| Linux   | `ubuntu-latest`  | `pnpm check`   |
| macOS   | `macos-latest`   | `pnpm check`   |
| Windows | `windows-latest` | `pnpm check`   |

The Ubuntu jobs additionally enforce `pnpm perf` and all Chromium/Firefox Playwright journeys. A configured matrix is not evidence that a remote run passed; record the actual commit and CI run URL in the Phase Report after pushing.

## Automated Windows checkout evidence

Observed on 2026-11-28 from a fresh local clone of commit `4f8b1db` at `C:\Users\pc\AppData\Local\Temp\MinKai Phase9 路径`, using Node v24.22.1 and pnpm 12.18.0:

```text
pnpm install --frozen-lockfile
Packages: +348
Done in 1m 20.1s using pnpm v12.18.0

pnpm check && pnpm test:e2e (cycle 1)
Test Files 92 passed (92)
Tests 799 passed (799)
26 passed (1.8m)

pnpm check && pnpm test:e2e (cycle 2)
Test Files 92 passed (92)
Tests 799 passed (799)
26 passed (1.7m)

pnpm check && pnpm test:e2e (cycle 3)
Test Files 92 passed (92)
Tests 799 passed (799)
26 passed (1.7m)
```

Each cycle also passed all six accents in both modes, `catalog:check` (15 models), the four license-script tests, and the 336-package license audit. Git checked the generated catalog barrel out as CRLF in this clone, exercising the MK-P9-018 fix. These are three consecutive local clean-checkout runs, not remote CI results; no Git remote is configured, so Linux/macOS/Windows hosted CI remains UNVERIFIED.

## Automated path coverage

Two existing file-backed suites now create their temporary data directories with both a space and the Unicode characters `路径`:

- `apps/server/test/vault-rotate-cli.test.ts` spawns the vault seed/read/rotate commands with argument arrays and verifies persisted keys and backups under that path.
- `tests/e2e/fixtures/services.ts` starts the real server, fake ComfyUI, and Vite with `DATA_DIR` under that path; every browser journey uses it.

These tests exercise runtime data paths, not a checkout whose parent directory contains spaces or Unicode. The manual checklist below closes that gap.

## Manual checklist

Use a fresh clone, not an existing workspace with build output. Example parent directories:

- POSIX: `/tmp/MinKai 路径`
- Windows: `C:\Users\your-name\Documents\MinKai 路径`

Replace `your-name` and use a writable location. Keep the Unicode characters; do not substitute an all-ASCII path.

### 1. Clean clone and install

- [ ] Clone into the chosen directory and open a terminal at that exact path.
- [ ] Run `pwd` (POSIX) or `cd` (Windows) and confirm spaces and `路径` are preserved.
- [ ] Run `node --version` and `pnpm --version`; record both below.
- [ ] Run `pnpm install --frozen-lockfile` without quoting or changing the repository path.
- [ ] Run `pnpm check`; all lint, typecheck, contrast, catalog, license, and test gates pass.
- [ ] Run `pnpm perf`; bundle, startup, and Canvas compiler budgets pass.

### 2. Desktop use and persistence

- [ ] Run `pnpm dev`, open `http://localhost:5173`, and complete a zero-key Demo generation.
- [ ] Add a test provider key; confirm only the masked last four characters appear, then remove it.
- [ ] Change theme mode and accent, reload, and confirm both persist.
- [ ] Import a valid `.minkai-app.json` whose filename contains spaces and `路径`, run it, and export it to the same kind of path.
- [ ] Import a valid preset from a filename containing spaces and `路径`, then use it in Studio.
- [ ] Confirm generated files remain inside the repository's `data/` directory and no path fragments are truncated in the UI.

### 3. Server data directory and CLI

- [ ] Stop the development server.
- [ ] From the repository root, run `pnpm --filter @minkai/server vault:rotate` once with the default `data/` path and confirm it reports success or that no persisted keys need rotation.
- [ ] Set `DATA_DIR` to a separate absolute directory containing spaces and `路径`, start the server, generate a Demo asset, then restart it and confirm history and asset bytes remain available.
- [ ] Remove the temporary data directory after stopping the server.

Shell syntax differs by platform:

```sh
# POSIX
DATA_DIR="/tmp/MinKai 路径/data" pnpm dev

# Windows PowerShell
$env:DATA_DIR = 'C:\Users\your-name\Documents\MinKai 路径\data'
pnpm dev
Remove-Item Env:DATA_DIR
```

### 4. Local ComfyUI path

If real ComfyUI is installed, also complete `docs/TESTING-LOCAL.md` with ComfyUI and its model files under paths containing spaces and Unicode. Confirm discovery, preflight, one real generation, cancel, and reconnect. This is real-hardware evidence; the fake server alone cannot satisfy it.

### 5. Browser and keyboard smoke test

- [ ] Repeat the keyboard-only walkthrough in `docs/ACCESSIBILITY.md` in the space/Unicode checkout.
- [ ] Run `pnpm test:e2e`; all Chromium and Firefox cases pass, including restart recovery and the 5,000-asset Gallery journey.

## Record the result

| Field                  | Value |
| ---------------------- | ----- |
| Date                   |       |
| OS and version         |       |
| Checkout path          |       |
| Node version           |       |
| pnpm version           |       |
| `pnpm check` result    |       |
| `pnpm perf` result     |       |
| `pnpm test:e2e` result |       |
| Manual issues found    |       |
| Defect IDs             |       |

## Current evidence and limits

- The CI matrix is configured for Linux, macOS, and Windows.
- Windows local runs have exercised spaces/Unicode in server and browser-service `DATA_DIR` paths.
- A full manual checkout-path pass on all three operating systems is not claimed until the checklist above is completed and recorded.
- Real ComfyUI behavior remains UNVERIFIED until the separate real-GPU checklist is completed.
