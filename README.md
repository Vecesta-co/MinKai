# MinKai

> Your models. Your keys. Your machine.

![Status: pre-alpha](https://img.shields.io/badge/status-pre--alpha-orange)

MinKai is an open-source, local-first generative image/video studio. Bring your own compute — hosted APIs with your keys, local models via ComfyUI, OpenAI-compatible LLMs — and create in a simple Studio backed by a powerful node-graph Canvas.

## Planned features

- **Bring your own compute** — hosted APIs with your keys, local models via ComfyUI, OpenAI-compatible LLMs
- **Studio** — a simple, guided creation surface
- **Canvas** — the node-graph workflow editor underneath Studio
- **Apps** — any workflow + a simple form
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

## Status

Pre-alpha. Phase 6 is in place: the local ComfyUI bridge (HTTP/WebSocket only, never bundled — ADR-002) with four starter workflow templates, a strict injection engine, preflight that names exactly which nodes/model files are missing and where to put them, an install guide when ComfyUI is unreachable, and an OpenAI-compatible LLM "Enhance prompt" helper with a before/after view. ComfyUI behavior is proven against a fake replay server, not real hardware; the templates stay UNVERIFIED until the manual real-GPU pass in [docs/TESTING-LOCAL.md](docs/TESTING-LOCAL.md). Phase 5 added real hosted REST adapters (Higgsfield, fal.ai, Replicate), a full Studio, and a first-run wizard that reaches a first generation in three clicks or fewer. Phase 4 added the provider framework, key vault, catalog, and job engine. One `Provider` interface covers hosted/local/LLM backends with a typed, retryable error taxonomy; a deterministic Mock provider runs every test and Demo mode with zero keys and zero real network calls. Provider keys are stored write-only in an AES-256-GCM vault (master key from `MINKAI_MASTER_KEY` or a generated owner-only file) and the API only ever returns masked last-4 values; a `vault:rotate` command re-encrypts everything under a fresh key. The catalog is one Zod-validated file per model with a generated barrel and a `pnpm catalog:check` gate. A SQLite-backed job engine handles per-provider concurrency, retryable-only exponential backoff, cancel, crash recovery on boot, and SSE job events; generated assets land in a content-addressed disk store with dedupe, size limits, and `sharp` WebP thumbnails. The Providers page manages write-only keys, tests connections, and shows a verification badge per provider (Demo / Contract-tested / Live). The Studio page offers Image/Video modes, a model picker with hardware-fit badges, a param form generated from each model's catalog schema, aspect/duration/seed/batch controls, reference drag-drop, a cost hint, live progress cards, and a gallery with search, favorites, sort, two-up compare, a keyboard lightbox, and favorite/download/reuse/delete (delete has a 5-second Undo). History persists; Ctrl/Cmd+Enter generates. A first-run wizard scans hardware, then offers a zero-key demo, a hosted-key path, or local ComfyUI setup; every provider error is rendered as a plain-language message with a fix-key/retry/switch-model action, never a raw stack. Phase 3: hardware detection and fit guidance — the server profiles CPU/RAM/GPU/VRAM via vendor tools (`nvidia-smi`, `rocm-smi`, macOS `system_profiler`) with a `systeminformation` fallback, tiers the machine (CPU only → Workstation), and the System page shows hardware cards, VRAM usage, and which catalog models will run well, slowly, or not at all. Live free-VRAM/RAM streams to a top-bar chip over SSE; a manual override corrects wrong detections. Phase 2: a themeable, accessible app shell — six accent themes × light/dark/system with no-flash persistence, a WCAG AA contrast gate in CI, collapsible sidebar, mobile drawer, Ctrl/Cmd+K command palette, toasts, skeletons, and a component gallery at `/dev/components`. Phase 1 foundation: runnable web + server monorepo, shared Zod schemas, SQLite storage with migrations, security baseline (loopback bind, Host allow-list, per-launch session token). Hosted API adapters shipped in Phase 5 as contract-tested REST clients (Replicate and fal.ai re-verified against official docs; Higgsfield partially verified — auth/polling confirmed, request body and upload still UNVERIFIED — and none run against the live API in CI). Canvas is not implemented yet; the ComfyUI local client and LLM helper shipped in Phase 6 as contract-tested adapters proven against a fake ComfyUI server, not real hardware.

- Architecture: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
- Decisions (ADRs): [docs/DECISIONS.md](docs/DECISIONS.md)
- Backlog: [docs/BACKLOG.md](docs/BACKLOG.md)
- External sources and licenses: [REFERENCES.md](REFERENCES.md)
- Contributor/agent rulebook: [AGENTS.md](AGENTS.md)

## Screenshots

Phase 5, captured in the in-app browser (fixed 851×651 viewport):

| First-run wizard | First demo generation |
| --- | --- |
| ![Welcome wizard with hardware scan](docs/screenshots/p5-wizard-welcome.png) | ![Demo result ready to open in Studio](docs/screenshots/p5-wizard-done.png) |

| Studio | Generation result | Two-up compare |
| --- | --- | --- |
| ![Studio image mode with param form](docs/screenshots/p5-studio-desktop.png) | ![Studio gallery result](docs/screenshots/p5-studio-result.png) | ![Lightbox compare view](docs/screenshots/p5-compare.png) |

Phase 6, captured in the in-app browser against the fake ComfyUI replay server (deterministic stand-in outputs, not real inference):

| Local generation via ComfyUI | Missing-model guidance |
| --- | --- |
| ![Studio result produced by the local ComfyUI bridge](docs/screenshots/p6-studio-comfyui-result.png) | ![ComfyUI panel naming each missing model file and where to put it](docs/screenshots/p6-comfy-missing-models-detail.png) |

## License

Apache-2.0 — see [LICENSE](LICENSE) and [NOTICE](NOTICE).

---

Built by Vansh Dhawan · Vecesta.co
