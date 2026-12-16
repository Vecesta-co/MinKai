# MinKai

> Your models. Your keys. Your machine.

![Status: pre-alpha](https://img.shields.io/badge/status-pre--alpha-orange)

MinKai is an open-source, local-first generative image/video studio. Bring your own compute — hosted APIs with your keys, local models via ComfyUI, OpenAI-compatible LLMs — and create in a simple Studio backed by a versioned workflow graph.

## Features

- **Studio** — guided image/video creation with schema-driven model params, cinema controls, presets, references, progress, and gallery
- **Apps** — publish a graph as a simple form, run seven original Demo-ready built-ins, and safely import/export `.minkai-app.json`
- **Canvas** — typed graph schema, topological compiler, per-node caching, and server execution over the same job engine, plus an interactive @xyflow/react editor with project persistence and a Studio “Open in Canvas” bridge
- **Presets and Library** — save effective Studio settings; search Apps, Presets, Projects, and Assets together
- **Bring your own compute** — hosted APIs with your keys, local models via ComfyUI, OpenAI-compatible LLMs
- **Hardware-aware** — detects CPU/RAM/GPU/VRAM and tells you what will run
- **Local-first and private** — your data, keys, and outputs stay on your machine
- **Delightful UX** — dark/light mode and accent themes: Pink, Gold, MinKai Green, Violet, Ocean, Mono

## Quick start

Requirements: Node 24+ (see `.nvmrc`) and pnpm 12 (`npm install -g pnpm`).

```sh
git clone <your-fork-url> minkai
cd minkai
pnpm i
pnpm dev
```

- Web: http://localhost:5173 (proxies `/api` to the server)
- Server: http://127.0.0.1:8787 (health at `/api/health`)
- Checks: `pnpm check` (lint + typecheck + WCAG contrast gate + catalog check + tests)

## Desktop app (Windows installer)

MinKai also builds as a Tauri 2 desktop app that hosts the same Fastify server and React Studio. Local build requirements: Node 24+, pnpm 12, Rust stable, and on Windows the MSVC Build Tools 2022 C++ workload plus the WebView2 runtime (included with Windows 11). The Tauri CLI is a local devDependency.

```sh
pnpm desktop:dev    # build web + server, stage the runtime, launch the dev shell
pnpm desktop:build  # build and bundle the Windows NSIS installer
```

- Output: `apps/desktop/src-tauri/target/release/bundle/nsis/MinKai_0.0.0_x64-setup.exe` (Windows x64; macOS/Linux code paths exist but are **UNVERIFIED**).
- Shell: `apps/desktop` is a thin Tauri 2 window with no bundled web code; it spawns the bundled Node runtime (`node.exe apps/server/dist/main.js`) on `127.0.0.1` with `PORT=0`, `SERVE_WEB=1`, `DATA_DIR=<per-user data dir>`, and a per-user master key, waits for the server’s `MINKAI_READY` line, then navigates the window to the loopback origin. Closing the window (or the shell crashing) kills the sidecar via a Windows Job Object or Unix process group. Installers bundle Node, the server, and the web build — never `data/` or model weights.
- Data directory: Windows `%APPDATA%\com.minkai.desktop` (macOS `~/Library/Application Support/com.minkai.desktop`, Linux `~/.local/share/com.minkai.desktop`) holds SQLite, assets, and `master.key`. The key is generated on first run (32 random bytes, 64 hex chars), restricted to the current user (0600 on Unix; protected DACL with one user ACE on Windows), reused on later launches, and never logged. Deleting or replacing it makes stored provider keys unrecoverable.
- Models are user-supplied — see the catalog license notes (`packages/catalog` records commercial/non-commercial model license metadata only). MinKai bundles no weights; ComfyUI checkpoints and LLMs are installed separately by the user.
- Production CSP for served Studio: `default-src 'self'; script-src 'self' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; connect-src 'self'; font-src 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'self'` (see ADR-016/ADR-017).

## Status

Pre-alpha. **Phase 8 is in place:** Studio publishing exposes selected graph parameters as labelled, constrained form fields; the Apps page runs them through the existing Canvas runner and job engine; seven original built-ins (Cinematic Shot, Product Photo, Portrait Studio, Motion Study, Storyboard Panels, Style Remix, Cover Concept) work with zero-key Demo defaults. App import is preview-first and data-only, with a 512 KiB limit, shared browser/server validation, exact form and execution-plan preview, and canonical export. Persistent presets support tags, search, favorites, Studio restoration, and import/export. Cinema controls compile shot type, lens, aperture, movement, lighting, and mood through per-model-family JSON rules. The unified Library searches Apps, Presets, Projects, and Assets.

**Phase 7 is complete (tag `phase-7`):** the versioned graph schema, typed-port validation, topological compiler, stable per-node cache keys, and server run-all/run-selected/cancel/skip-on-failure runner are joined by an interactive @xyflow/react editor with undo/redo, clipboard, multi-select, snapping, minimap, keyboard shortcuts, and revisioned autosave. Projects support create/open/duplicate/delete plus validated JSON import/export, and the Library exposes open, duplicate, export, and delete. Studio's "Open in Canvas" converts the current form or a gallery item into a runnable project. The 200-node interactive gate holds p95 under 32 ms in Chromium and Firefox; see [docs/PERFORMANCE.md](docs/PERFORMANCE.md).

Earlier phases remain in place:

- **Phase 6:** local ComfyUI bridge over HTTP/WebSocket only, four starter templates, strict injection, preflight, install guidance, and an OpenAI-compatible "Enhance prompt" helper. ComfyUI behavior is proven only against a fake replay server, not real hardware; templates stay UNVERIFIED until the manual pass in [docs/TESTING-LOCAL.md](docs/TESTING-LOCAL.md).
- **Phase 5:** contract-tested hosted REST adapters for Higgsfield, fal.ai, and Replicate; full Studio and a first-run wizard. Replicate and fal.ai contracts were doc-verified; Higgsfield request-body and upload details remain UNVERIFIED. No live API run is claimed.
- **Phase 4:** provider interface, deterministic Mock provider, AES-256-GCM write-only key vault, per-model catalog, SQLite job engine, retries, cancellation, crash recovery, SSE, and content-addressed Assets with thumbnails.
- **Phase 3:** hardware probes and fit guidance with live CPU/RAM/GPU stats and a manual override.
- **Phase 2:** six accent themes × light/dark/system, no-flash persistence, WCAG AA contrast gate, responsive shell, command palette, toasts, and component gallery.
- **Phase 1:** pnpm monorepo, shared Zod contracts, Fastify server, SQLite migrations, loopback bind, Host allow-list, and per-launch session token.

Demo generation uses the deterministic Mock provider: no keys, GPU, weights, or real network calls. MinKai never downloads model weights automatically and bundles none.

- Architecture: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
- Decisions (ADRs): [docs/DECISIONS.md](docs/DECISIONS.md)
- Backlog: [docs/BACKLOG.md](docs/BACKLOG.md)
- External sources and licenses: [REFERENCES.md](REFERENCES.md)
- Performance budgets and measurements: [docs/PERFORMANCE.md](docs/PERFORMANCE.md)
- Cross-platform and path-portability checklist: [docs/CROSS-PLATFORM.md](docs/CROSS-PLATFORM.md)
- Contributor/agent rulebook: [AGENTS.md](AGENTS.md)

## Screenshots

Phase 5, captured in the in-app browser (fixed 851×651 viewport):

| First-run wizard                                                             | First demo generation                                                       |
| ---------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| ![Welcome wizard with hardware scan](docs/screenshots/p5-wizard-welcome.png) | ![Demo result ready to open in Studio](docs/screenshots/p5-wizard-done.png) |

| Studio                                                                       | Generation result                                               | Two-up compare                                            |
| ---------------------------------------------------------------------------- | --------------------------------------------------------------- | --------------------------------------------------------- |
| ![Studio image mode with param form](docs/screenshots/p5-studio-desktop.png) | ![Studio gallery result](docs/screenshots/p5-studio-result.png) | ![Lightbox compare view](docs/screenshots/p5-compare.png) |

Phase 6, captured in the in-app browser against the fake ComfyUI replay server (deterministic stand-in outputs, not real inference):

| Local generation via ComfyUI                                                                         | Missing-model guidance                                                                                                   |
| ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| ![Studio result produced by the local ComfyUI bridge](docs/screenshots/p6-studio-comfyui-result.png) | ![ComfyUI panel naming each missing model file and where to put it](docs/screenshots/p6-comfy-missing-models-detail.png) |

Phase 8, captured in the in-app browser with the Mock provider:

| Imported App result                                                                            | Unified Library search                                                                           |
| ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| ![Imported Cinematic Shot App after a successful Demo run](docs/screenshots/p8-app-result.png) | ![Library filtering Apps, Presets, Projects, and Assets](docs/screenshots/p8-library-search.png) |

## License

Apache-2.0 — see [LICENSE](LICENSE) and [NOTICE](NOTICE).

---

Built by Vansh Dhawan · Vecesta.co
