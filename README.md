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
- Checks: `pnpm check` (lint + typecheck + WCAG contrast gate + tests)

## Status

Pre-alpha. Phase 3 is in place: hardware detection and fit guidance — the server profiles CPU/RAM/GPU/VRAM via vendor tools (`nvidia-smi`, `rocm-smi`, macOS `system_profiler`) with a `systeminformation` fallback, tiers the machine (CPU only → Workstation), and the System page shows hardware cards, VRAM usage, and which catalog models will run well, slowly, or not at all. Live free-VRAM/RAM streams to a top-bar chip over SSE; a manual override corrects wrong detections. Phase 2: a themeable, accessible app shell — six accent themes × light/dark/system with no-flash persistence, a WCAG AA contrast gate in CI, collapsible sidebar, mobile drawer, Ctrl/Cmd+K command palette, toasts, skeletons, and a component gallery at `/dev/components`. Phase 1 foundation: runnable web + server monorepo, shared Zod schemas, SQLite storage with migrations, security baseline (loopback bind, Host allow-list, per-launch session token). Studio, Canvas, and provider features are not implemented yet.

- Architecture: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
- Decisions (ADRs): [docs/DECISIONS.md](docs/DECISIONS.md)
- Backlog: [docs/BACKLOG.md](docs/BACKLOG.md)
- External sources and licenses: [REFERENCES.md](REFERENCES.md)
- Contributor/agent rulebook: [AGENTS.md](AGENTS.md)

## License

Apache-2.0 — see [LICENSE](LICENSE) and [NOTICE](NOTICE).

---

Built by Vansh Dhawan · Vecesta.co
