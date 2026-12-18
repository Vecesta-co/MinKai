# MinKai - Release v0.1.0-alpha

> Release evidence and verification status for MinKai v0.1.0-alpha, including what is verified, what is deferred, and how to install.

Part of MinKai - by Vansh Dhawan / Vecesta.co. Licensed under Apache-2.0.

Released 2026-12-16. Linux application verification completed 2026-12-18.

## Status at a glance

| Area                                | Status         | Evidence                                                             |
| ----------------------------------- | -------------- | -------------------------------------------------------------------- |
| Linux application checks            | **VERIFIED**   | Kali VM, Node 26.15.1, pnpm 12.18.0: `pnpm check` 936/936 twice      |
| Windows x64 application checks      | **VERIFIED**   | `pnpm check` 936/936, e2e 42/42 Chromium + Firefox, 42/42 re-run     |
| Windows x64 Tauri desktop installer | **VERIFIED**   | `MinKai_0.0.0_x64-setup.exe` (~39 MiB), installed and smoke-tested   |
| Local generation on CPU (GT 730)    | **VERIFIED**   | Anima text-only 1024x1024 and SnapRefSimple reference 512x512        |
| Local generation quality on GPU     | **UNVERIFIED** | Needs a GPU with adequate VRAM (RTX 3060 12 GB or better)            |
| Hosted provider APIs (live)         | **CONTRACT**   | Adapters are contract-tested; no live keys or calls were used        |
| macOS desktop                       | **DEFERRED**   | Needs a public remote for GitHub Actions `macos-latest`              |
| Linux desktop installer             | **NOT BUILT**  | Linux application checks are verified; WebKitGTK build not attempted |
| Installer signing / notarization    | **NOT DONE**   | No budget for certificates; Windows installer is unsigned            |
| Auto-update                         | **NOT DONE**   | No updater endpoint or signing key configured                        |
| Video models                        | **DEFERRED**   | Motion Study Demo App returns a representative frame, not a clip     |

## Verified

- **Linux application checks (Kali VM):** **VERIFIED.** Node 26.15.1, pnpm
  12.18.0. `pnpm check` passed **936/936** twice on 2026-12-18 with all gates
  green (lint, typecheck, contrast, catalog:check, license audit with 8
  exceptions, `pnpm format:check`, Vitest), no flake. The manual Kali commands
  in gitignored `reports/step-11-kali-manual.md` were used for the verification;
  that file was deleted after the pass.
- **Automated checks (Windows):** `pnpm check` passes - 114 test files, **936
  tests** (lint, typecheck, contrast, catalog, license audit, Vitest).
  `pnpm format:check` passes.
- **End-to-end and performance:** e2e suite passed in Chromium and Firefox
  (42/42) and performance budgets passed in Step 10.
- **Local image generation, text-only (Anima Base v1 on ComfyUI CPU):** job
  `2e072ad0` completed at 30 steps / 1024px / `er_sde` / `simple` / seed 42 on
  the GT 730 / 8 GB RAM machine (~2 h 22 m). Output image:
  `reports/step-9-artifacts/text-only-anima-snapref.png` (also published as
  `assets/screenshots/output-text-only.png`).
- **Reference-generation plumbing (SnapRefSimple active path):** verified on
  CPU at 5 steps / 512x512 / CFG 4 / `er_sde` / `simple` / seed 42. MinKai job
  `cc00e933-d95e-49b0-a6da-4531ca393e00` submitted ComfyUI prompt
  `ce6d1c2d-dac1-4f21-b112-507ed47b2ab1` with node `10` (`SnapRefSimple`,
  adapter `snapref_v3.safetensors`, uploaded reference attached) and sampler
  node `5` wired to `model: ["10", 0]` - not the text-only bypass
  (`model: ["1", 0]`). Duration: 1,196.78 s (~19 min 57 s). Output:
  `reports/step-9-artifacts/reference-gen-plumbing.png` (PNG, 512x512,
  SHA-256 matches ComfyUI output `anima_00003_.png`). Recorded in docs commit
  `adcd4f0`. The active SnapRef path was verified on CPU, not on a GPU.
- **Windows Tauri desktop:** x64 NSIS installer built
  (`MinKai_0.0.0_x64-setup.exe`, ~39 MiB), installed and smoke-tested with the
  bundled Node sidecar, loopback-only server, zero CSP violations, and clean
  teardown. Master-key persistence verified: `%APPDATA%\com.minkai.desktop\master.key`
  is generated once, reused across cold/warm launches, and protected by a
  user-only Windows DACL (`icacls`). See ADR-017.
- **Production CSP hardening:** no `'unsafe-eval'` in production `script-src`;
  Zod runs jitless through `apps/web/public/zod-config.js`; CSP is enforced by
  the server and covered by tests (commit `1a531cf`).

## Deferred

- **Reference-generation quality on GPU:** CPU plumbing is verified, but
  quality validation needs a GPU with adequate VRAM (RTX 3060 12 GB or better).
- **macOS desktop:** deferred - requires a public repository for GitHub Actions
  `macos-latest`; no public remote is configured. Enable later by pushing to a
  public remote.
- **Linux desktop build:** the Linux application checks (`pnpm check`) are
  verified in Kali, but the optional WebKitGTK + Rust desktop build has not
  been attempted and no Linux desktop installer has been built.
- **Signing and notarization:** not done by decision (cost / no budget). The
  Windows installer is unsigned.
- **Auto-update:** no updater endpoint or signing key configured; users update
  manually by installing a newer build.
- **Video models:** future work.
- **Linux/macOS renderer parity and desktop CI:** parked in
  [BACKLOG.md](BACKLOG.md).

## Hardware requirements

- Practical GPU target: **NVIDIA RTX 3060 12 GB or better** (recommended).
- Template estimate for Anima + SnapRef: minimum 8 GB VRAM (SnapRef cached
  reference K/V included), 16 GB RAM, ~6.5 GB disk for weights.
- CPU fallback works on the GT 730 / 8 GB RAM machine but is impractical:
  ~2.5 h per 1024px / 30-step image (~5 min/step); reference generation at
  512px / 5 steps took ~20 min.
- The four user-supplied model files total ~6.5 GB; ComfyUI plus Python
  dependencies require additional disk space.

## Install instructions (Windows x64)

The release artifact is the Tauri NSIS installer produced by
`pnpm desktop:build` at
`apps/desktop/src-tauri/target/release/bundle/nsis/MinKai_0.0.0_x64-setup.exe`.
The installer bundles MinKai's web/UI, server, and Node runtime; it does not
include ComfyUI, model weights, or user data.

1. Install and start [ComfyUI](https://github.com/comfyanonymous/ComfyUI) on
   the same machine so it listens on `http://127.0.0.1:8188`.
2. Supply the four model files yourself in ComfyUI's `models` folder:
   - `models/diffusion_models/anima-base-v1.0.safetensors`
   - `models/text_encoders/qwen_3_06b_base.safetensors`
   - `models/vae/qwen_image_vae.safetensors`
   - `models/loras/snapref_v3.safetensors`
3. Install the SnapRef custom node by copying the `comfyui_nodes/snapref`
   folder from <https://github.com/ArcAnima/SnapRef> into
   `ComfyUI/custom_nodes/snapref`, then restart ComfyUI.
4. Run `MinKai_0.0.0_x64-setup.exe`. On first launch, use System/Providers to
   confirm ComfyUI is reachable and run preflight for `anima-snapref-local`;
   it must report 5/5 checks with no missing nodes or models.
5. Generate with the Anima + SnapRef model. Attach a reference image for the
   SnapRef path, or leave it empty for the text-only bypass path.

For manual real-hardware validation, see [TESTING-LOCAL.md](TESTING-LOCAL.md).

## Licenses

Anima Base v1 and SnapRef v3 are **non-commercial** weights supplied by the
user; MinKai does not bundle, redistribute, or download them. ComfyUI is an
external GPL-3.0 application accessed only over HTTP/WebSocket; MinKai does not
link or copy its code. MinKai itself is Apache-2.0.

## Known limitations

- CPU mode is very slow (~2.5 h/image at 1024px / 30 steps; ~20 min at 512px /
  5 reference steps).
- Reference-generation quality has not been verified on a GPU; only the active
  SnapRefSimple plumbing and CPU execution are verified.
- Linux application checks are verified in Kali; the Linux desktop installer
  has not been built.
- macOS desktop is unverified and deferred.
- Windows installer is unsigned; auto-update is not implemented.
- The release tag is `v0.1.0-alpha`; the built Windows installer carries the
  package version `0.0.0` because version bumping is not part of this release
  step.

See [KNOWN-ISSUES.md](KNOWN-ISSUES.md) for the full defect ledger and
[CHANGELOG.md](../CHANGELOG.md) for what shipped.
