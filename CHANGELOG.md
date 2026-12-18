# Changelog

All notable changes to MinKai are documented here.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/) for
release tags. The workspace `package.json` version stays `0.0.0` during the
alpha; release tags carry the marketing version.

## [Unreleased]

Nothing yet.

## [0.1.0-alpha] — 2026-12-18

First public alpha. Local-first generative image and video studio: your models,
your keys, your machine.

### Added

- **Workspace:** pnpm monorepo with shared Zod contracts (`packages/shared`),
  workflow compiler and ComfyUI templates (`packages/workflows`), provider
  adapters and HTTP client (`packages/providers`), model catalog
  (`packages/catalog`), UI primitives (`packages/ui`), Fastify + SQLite server
  (`apps/server`), React + Vite web studio (`apps/web`), Tauri 2 desktop shell
  (`apps/desktop`), and a recorded fake ComfyUI (`packages/fake-comfyui`).
- **Studio:** model picker with hardware-fit badges, prompt and negative prompt,
  parameter form, aspect ratio / duration / batch / seed controls, reference
  image upload, cinema prompt controls, prompt enhancement, progress cards with
  cancel/retry, gallery with lightbox, compare, favorites, search, sort, reuse
  settings, save preset, and publish as App.
- **Onboarding:** first-run wizard with automatic hardware probe, zero-key
  Mock demo generation, hosted-provider shortcut, and local ComfyUI shortcut;
  replayable from Settings.
- **Providers:** deterministic Mock providers (hosted image, local image,
  OpenAI-compatible LLM), hosted adapters for fal, Replicate, and Higgsfield,
  local ComfyUI bridge, and any OpenAI-compatible LLM endpoint for prompt
  enhancement.
- **Vault:** AES-256-GCM encrypted provider keys, write-only key submission,
  masked last-4 display, master-key resolution from environment or local file,
  and key rotation support.
- **Job engine:** SQLite-backed queue with per-provider concurrency limits,
  retry with exponential backoff for retryable failures (3 attempts, 500 ms base,
  30 s cap), crash recovery that re-queues running jobs, and Server-Sent Events
  (`/api/events`) with replay by `Last-Event-ID`.
- **Assets:** content-addressed local asset store with generated WebP
  thumbnails, favorites, download, deletion, and local reference uploads.
- **Canvas:** typed version-2 graph contract, pure compiler with topological
  waves and stable per-node cache keys, server-side runner with Run All, Run
  Selected (selection plus upstream closure; others skipped), and Cancel.
  Interactive `@xyflow/react` editor with palette, typed connections, undo/redo,
  clipboard, multi-select, snapping, minimap, keyboard shortcuts, revisioned
  autosave, and project create/open/duplicate/delete, import, and export.
  Studio's "Open in Canvas" bridges the current Studio settings into a new
  project without overwriting existing work.
- **Apps:** seven built-in Demo-ready Apps (Cinematic Shot, Product Photo,
  Portrait Studio, Motion Study, Storyboard Panels, Style Remix, Cover
  Concept), publish-from-Studio flow, and preview-first, size-limited JSON
  import/export.
- **Presets and Library:** persistent presets with search, favorites, tags, and
  validated import/export; unified Library search across Apps, Presets,
  Projects, and Assets.
- **Hardware and theming:** cross-platform hardware detection, model fit
  guidance ("runs well / runs slow / won't fit"), CPU-only fallback guidance,
  light/dark modes, and six accent themes.
- **Local ComfyUI path:** ComfyUI discovery, preflight with actionable missing
  model/node guidance, reference uploads, WebSocket progress tracking, and
  templates for SD 1.5 t2i/i2i, Wan 2.2 t2v/i2v, and Anima Base v1 + SnapRef
  (text-only bypass or reference path).
- **Desktop app:** Tauri 2 shell bundling a production Node sidecar on an
  ephemeral loopback port, persistent user-protected master key, Windows Job
  Object and Unix process-group cleanup, single-instance focus, and a Windows
  x64 NSIS installer (~39 MiB; unsigned).
- **Project packaging:** brand assets, real UI screenshots, real local pipeline
  outputs, Mermaid architecture/flow diagrams, open-source community files,
  flagship README, and a self-contained GitHub Pages landing site in `site/`.
- **Automation:** `pnpm check` (lint, typecheck, contrast, catalog, license
  audit, 936 Vitest tests), `pnpm format:check`, 42 Playwright e2e tests
  (Chromium + Firefox), accessibility/axe checks, performance budgets, and a
  three-OS CI matrix.

### Changed

- Linux application checks are **VERIFIED**: `pnpm check` passed 936/936 twice
  on Kali Linux (Node 26.15.1, pnpm 12.18.0) on 2026-12-18.
- License allowlist now applies exceptions to all platform binaries of
  `sharp-libvips-*` and `lightningcss-*`, so Linux installs audit cleanly.
- README rewritten as a complete project guide; docs carry consistent headers
  and attribution.
- Desktop sidecar negotiation uses `PORT=0` with a `MINKAI_READY` handshake and
  `WEB_ORIGIN=auto`.

### Fixed

- LLM test mock serializes reply bodies for Node 24 compatibility.
- Zod runs jitless in production so the strict CSP works without
  `'unsafe-eval'`.
- License audit no longer reports false failures for approved Linux platform
  variants of native optional dependencies.

### Security

- Production CSP hardened: `script-src 'self'`, no `'unsafe-eval'`, theme
  bootstrap as an external module (MK-P9-006 closed).
- Loopback-only binding, Host allow-list, Origin/CORS checks, and per-session
  tokens on mutations.
- Hosted-provider SSRF guard defaults to public-only targets and refuses
  redirects; local providers keep LAN access without metadata/link-local access.
- Key-leak gate test covers canary keys through configuration, listing,
  testing, a full job, asset reads, and deletion.
- Upload sniffing and size limits, asset path traversal guards, and size-limited
  JSON-only App/preset/project imports.

### Verified

- **Windows x64:** `pnpm check` 936/936, e2e 42/42 in Chromium and Firefox,
  Tauri desktop installer built and smoke-tested with the bundled Node sidecar,
  zero CSP violations, master-key persistence and user-only DACL confirmed.
- **Linux (Kali VM, Node 26.15.1, pnpm 12.18.0):** `pnpm check` 936/936 twice,
  all gates green.
- **Real local generation (CPU, GT 730 / 8 GB RAM):** Anima Base v1 text-only
  job completed at 1024×1024, 30 steps, seed 42 (~2 h 22 m); SnapRefSimple
  reference path completed at 512×512, 5 steps (~19 m 57 s) with the active
  SnapRef node wired to the sampler.

### Known limitations

- Reference-generation quality on GPU has not been validated; CPU plumbing and
  execution are verified.
- CPU-only generation is impractical for daily use (~2.5 h per 1024×1024 image).
- macOS desktop is unverified and deferred; the Linux desktop installer has not
  been built (Linux application checks are verified).
- Windows installer is unsigned; there is no auto-update.
- Video models and video-model generation quality are future work (the Motion
  Study Demo App returns a representative frame, not a playable clip).
- Live hosted provider APIs are contract-tested, not live-verified.
- Model weights (including Anima Base v1 and SnapRef) are not bundled and are
  supplied by the user; Anima and SnapRef weights are non-commercial.

See [docs/RELEASE.md](docs/RELEASE.md) and [docs/KNOWN-ISSUES.md](docs/KNOWN-ISSUES.md)
for the full release evidence and issue ledger.

[Unreleased]: https://github.com/REPO_OWNER/minikai/compare/v0.1.0-alpha...HEAD
[0.1.0-alpha]: https://github.com/REPO_OWNER/minikai/releases/tag/v0.1.0-alpha
