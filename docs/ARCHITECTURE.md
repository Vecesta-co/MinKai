# MinKai — Architecture

> Your models. Your keys. Your machine.

MinKai is an open-source, local-first generative image/video studio by Vansh Dhawan (Vecesta.co). This document describes the intended architecture. Phase 3 is in place: on top of the Phase 1 foundation (pnpm monorepo, shared Zod schemas, secured Fastify server with SQLite storage and SSE) and the Phase 2 themeable app shell (`packages/ui`), the server now profiles the host hardware (vendor GPU probes + generic fallback), tiers the machine, and `packages/catalog` turns specs into "what will run" fit verdicts surfaced on the System page and a live top-bar chip.

## Pillars

1. **Bring your own compute.** Hosted APIs with the user's own keys, local models via ComfyUI, and OpenAI-compatible LLMs. No mandatory cloud account.
2. **Studio on top of Canvas.** Studio is the simple, guided creation surface. Canvas is the node-graph editor underneath it. Apps = a workflow + a simple form.
3. **Hardware-aware.** Detects CPU/RAM/GPU/VRAM and tells the user what will run locally before they try.
4. **Local-first and private.** Data, keys, and outputs stay on the user's machine. The server binds 127.0.0.1.
5. **Delightful UX.** Dark/light mode and accent themes: Pink, Gold, MinKai Green, Violet, Ocean, Mono.

## Stack

| Layer      | Choice                                                  |
| ---------- | ------------------------------------------------------- |
| Monorepo   | pnpm workspaces, TypeScript strict                      |
| Web        | React + Vite + Tailwind v4 + shadcn/ui                  |
| Server     | Fastify + Zod + pino                                    |
| Storage    | SQLite (embedded libsql) + Drizzle                      |
| Node graph | @xyflow/react                                           |
| Testing    | Vitest, Testing Library, Playwright (from Phase 9), axe |

## Repository layout

```
apps/
  web/               # React + Vite client: Studio, Canvas, Apps, Settings
  server/            # Fastify API, binds 127.0.0.1
packages/
  shared/            # Types and Zod schemas shared across apps
  providers/         # Provider adapters: hosted APIs, ComfyUI client, OpenAI-compatible LLMs
  catalog/           # Model catalog and hardware-requirement metadata
  workflows/         # Workflow graph model, validation, execution
  ui/                # Shared UI components and theme tokens
docs/                # Architecture, ADRs, backlog
scripts/             # Dev/build/release scripts
.github/workflows/   # CI
```

## Runtime architecture

- **apps/web** talks only to **apps/server** over HTTP (plus WebSocket for job progress). It never sees provider keys in plaintext: keys are write-only and the UI only displays masked values.
- **apps/server** is the single boundary. Zod validation on every HTTP request, env var, file read, and provider response; pino logging with secret redaction; Host-header allow-list plus per-session token.
- **packages/providers** defines one adapter interface per capability (image, video, LLM). Hosted adapters call user-keyed APIs. The ComfyUI adapter talks to a separate, user-installed ComfyUI process over HTTP/WebSocket only — never bundled or copied (ADR-002). The LLM adapter targets OpenAI-compatible endpoints.
- **packages/catalog** describes models and their estimated hardware requirements. Its pure fit engine combines a requirement with a detected `HardwareProfile` and returns runs-well / runs-slow / wont-fit / unknown plus a human-readable reason and suggestion.
- **packages/workflows** owns the graph model: Canvas edits it, Apps render a simple form over it, the server executes it.
- **SQLite + Drizzle** stores settings, write-only key material, workflows, apps, and job history under `data/` (gitignored).

## Hardware detection (Phase 3)

`apps/server/src/hardware/` runs one probe per vendor behind a common interface: `nvidia-smi` (CSV), `rocm-smi` (JSON, Linux), `sysctl` + `system_profiler` (macOS, unified memory), and a `systeminformation` fallback. All spawns go through one runner: argument arrays, 3 s timeout, output cap, structured failures — probes never throw or hang. Vendor results replace generic readings for the same vendor; GPUs sort by VRAM. Tier thresholds are a data table (ADR-008). The profiler caches 30 s, validates the final profile with Zod, and applies a settings-backed manual override. `GET /api/system/profile`, `POST /api/system/refresh`, and `GET /api/system/live` (SSE, 2 s free-VRAM/RAM ticks) expose it; the System page and top-bar chip consume it.

## Security posture (summary)

Server binds 127.0.0.1; Host-header allow-list plus per-session token; API keys are write-only and masked in the UI; no secrets in git, logs, or API responses; subprocesses spawn with argument arrays, never shell strings; uploads are validated and size-limited; every input-derived path has a traversal guard and every user-supplied URL an SSRF guard.

## Theming

Tailwind v4 + shadcn/ui design tokens. Dark/light modes; accent themes Pink, Gold, MinKai Green, Violet, Ocean, Mono. Theme definitions live in packages/ui.
