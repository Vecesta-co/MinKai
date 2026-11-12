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

Pre-alpha. Phase 4 is in place: the provider framework, key vault, catalog, and job engine. One `Provider` interface covers hosted/local/LLM backends with a typed, retryable error taxonomy; a deterministic Mock provider runs every test and Demo mode with zero keys and zero real network calls. Provider keys are stored write-only in an AES-256-GCM vault (master key from `MINKAI_MASTER_KEY` or a generated owner-only file) and the API only ever returns masked last-4 values; a `vault:rotate` command re-encrypts everything under a fresh key. The catalog is one Zod-validated file per model with a generated barrel and a `pnpm catalog:check` gate. A SQLite-backed job engine handles per-provider concurrency, retryable-only exponential backoff, cancel, crash recovery on boot, and SSE job events; generated assets land in a content-addressed disk store with dedupe, size limits, and `sharp` WebP thumbnails. The Providers page manages keys and tests connections; the Studio page runs a full Demo generation through the real engine. Phase 3: hardware detection and fit guidance — the server profiles CPU/RAM/GPU/VRAM via vendor tools (`nvidia-smi`, `rocm-smi`, macOS `system_profiler`) with a `systeminformation` fallback, tiers the machine (CPU only → Workstation), and the System page shows hardware cards, VRAM usage, and which catalog models will run well, slowly, or not at all. Live free-VRAM/RAM streams to a top-bar chip over SSE; a manual override corrects wrong detections. Phase 2: a themeable, accessible app shell — six accent themes × light/dark/system with no-flash persistence, a WCAG AA contrast gate in CI, collapsible sidebar, mobile drawer, Ctrl/Cmd+K command palette, toasts, skeletons, and a component gallery at `/dev/components`. Phase 1 foundation: runnable web + server monorepo, shared Zod schemas, SQLite storage with migrations, security baseline (loopback bind, Host allow-list, per-launch session token). Canvas and real provider adapters (hosted APIs, ComfyUI, LLMs) are not implemented yet.

- Architecture: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
- Decisions (ADRs): [docs/DECISIONS.md](docs/DECISIONS.md)
- Backlog: [docs/BACKLOG.md](docs/BACKLOG.md)
- External sources and licenses: [REFERENCES.md](REFERENCES.md)
- Contributor/agent rulebook: [AGENTS.md](AGENTS.md)

## License

Apache-2.0 — see [LICENSE](LICENSE) and [NOTICE](NOTICE).

---

Built by Vansh Dhawan · Vecesta.co
