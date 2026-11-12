# MinKai — Architecture

> Your models. Your keys. Your machine.

MinKai is an open-source, local-first generative image/video studio by Vansh Dhawan (Vecesta.co). This document describes the intended architecture. Phase 2 is in place: on top of the Phase 1 foundation (pnpm monorepo, shared Zod schemas, secured Fastify server with SQLite storage and SSE), a themeable app shell lives in `packages/ui` — CSS-as-data accent themes, a no-flash theme engine, a WCAG AA contrast gate, and the shell components (sidebar, command palette, toasts) consumed by `apps/web`.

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
- **packages/catalog** describes models and their hardware requirements. Combined with detected specs (systeminformation), it powers the "what will run" guidance.
- **packages/workflows** owns the graph model: Canvas edits it, Apps render a simple form over it, the server executes it.
- **SQLite + Drizzle** stores settings, write-only key material, workflows, apps, and job history under `data/` (gitignored).

## Security posture (summary)

Server binds 127.0.0.1; Host-header allow-list plus per-session token; API keys are write-only and masked in the UI; no secrets in git, logs, or API responses; subprocesses spawn with argument arrays, never shell strings; uploads are validated and size-limited; every input-derived path has a traversal guard and every user-supplied URL an SSRF guard.

## Theming

Tailwind v4 + shadcn/ui design tokens. Dark/light modes; accent themes Pink, Gold, MinKai Green, Violet, Ocean, Mono. Theme definitions live in packages/ui.
