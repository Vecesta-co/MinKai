# MinKai — Architecture

> Your models. Your keys. Your machine.

MinKai is an open-source, local-first generative image/video studio by Vansh Dhawan (Vecesta.co). This document describes the intended architecture. Phase 6 is in place: on top of the Phase 1 foundation (pnpm monorepo, shared Zod schemas, secured Fastify server with SQLite storage and SSE), the Phase 2 themeable app shell (`packages/ui`), Phase 3 hardware detection + fit guidance, and the Phase 4 provider framework (`packages/providers`), AES-256-GCM key vault, per-model catalog (`packages/catalog`), and reliable job engine with a content-addressed asset store, the app has real hosted REST adapters (Higgsfield, fal.ai, Replicate) behind the same `Provider` interface, a full Studio (image/video modes, schema-driven params, gallery, persisted history), and a first-run wizard that reaches a first generation in three clicks or fewer. Phase 6 adds the local ComfyUI bridge (HTTP/WebSocket only, ADR-002/ADR-013) with workflow templates, strict injection, preflight and an install guide, plus an OpenAI-compatible LLM prompt enhancer. The Providers page manages write-only keys and a local ComfyUI panel; the Studio page and the wizard's demo run a full generation through the real job engine using a deterministic Mock provider — zero real network calls and zero keys required. ComfyUI behavior is proven against a fake replay server, not real hardware (docs/TESTING-LOCAL.md).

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
  workflows/         # ComfyUI API-format templates, params maps, strict injection engine
  fake-comfyui/      # Recorded HTTP/WebSocket replay server for tests (dev only)
  ui/                # Shared UI components and theme tokens
docs/                # Architecture, ADRs, backlog
scripts/             # Dev/build/release scripts
.github/workflows/   # CI
```

## Runtime architecture

- **apps/web** talks only to **apps/server** over HTTP, plus SSE for job progress (`/api/events`) and live hardware stats (`/api/system/live`). It never sees provider keys in plaintext: keys are write-only and the UI only displays masked last-4 values.
- **apps/server** is the single boundary. Zod validation on every HTTP request, env var, file read, and provider response; pino logging with secret redaction; Host-header allow-list plus per-session token.
- **packages/providers** defines one `Provider` interface (`id`, `displayName`, `kind`, `capabilities()`, `listModels()`, `validateCredentials()`, `submit()`, `poll()`, `cancel()`, optional `stream()`) over normalized `GenerationRequest` / `GenerationResult` types and a typed error taxonomy (auth, rate-limit, invalid-input, provider-down, timeout, canceled, unsupported) with a `retryable` flag. Phase 4 shipped a deterministic `MockProvider`; Phase 5 adds independent REST adapters for Higgsfield, fal.ai, and Replicate over a shared `HostedProvider` base and one HTTP module that maps transport failures to the taxonomy (ADR-011). Phase 6 adds the ComfyUI adapter, which talks to a separate user-installed process over HTTP/WebSocket only — never bundled or copied (ADR-002, ADR-013) — and an OpenAI-compatible LLM adapter (kind `llm`) used for prompt enhancement.
- **packages/catalog** holds one TS file per model (name, provider, capabilities, Zod params, defaults, optional `ModelRequirement`) with a generated barrel and a `pnpm catalog:check` gate. Its pure fit engine combines a requirement with a detected `HardwareProfile` and returns runs-well / runs-slow / wont-fit / unknown plus a human-readable reason and suggestion.
- **packages/workflows** holds the ComfyUI starter templates (API-format JSON + a params map per template) and the strict injection engine the server runs. The Canvas graph model (Phase 7) will live here too: Canvas edits it, Apps render a simple form over it, the server executes it.
- **SQLite + Drizzle** stores settings, write-only key material (encrypted envelopes), workflows, apps, the job queue, and asset metadata under `data/` (gitignored). Generated asset bytes live on disk in a content-addressed store under `data/assets/`.

## Hardware detection (Phase 3)

`apps/server/src/hardware/` runs one probe per vendor behind a common interface: `nvidia-smi` (CSV), `rocm-smi` (JSON, Linux), `sysctl` + `system_profiler` (macOS, unified memory), and a `systeminformation` fallback. All spawns go through one runner: argument arrays, 3 s timeout, output cap, structured failures — probes never throw or hang. Vendor results replace generic readings for the same vendor; GPUs sort by VRAM. Tier thresholds are a data table (ADR-008). The profiler caches 30 s, validates the final profile with Zod, and applies a settings-backed manual override. `GET /api/system/profile`, `POST /api/system/refresh`, and `GET /api/system/live` (SSE, 2 s free-VRAM/RAM ticks) expose it; the System page and top-bar chip consume it.

## Providers, vault, catalog, and jobs (Phase 4)

- **Key vault** (`apps/server/src/vault/`, ADR-009). AES-256-GCM envelopes (`node:crypto`, no dependency) with a per-secret random IV and an authenticating tag. The master key comes from `MINKAI_MASTER_KEY` (64 hex) or a generated `data/master.key` (0600 on POSIX; best-effort on Windows). `KeyVault` is the only component that sees plaintext; every external surface returns masked last-4 only. `pnpm --filter @minkai/server vault:rotate` re-encrypts all keys under a fresh master key in one transaction, staging the new key and keeping a `.bak`.
- **Provider registry** (`apps/server/src/providers/registry.ts`). Three deterministic mocks: `mock-hosted` (key required), `mock-local` (no key, serves the catalog's text-to-image models — the zero-key Demo path), and `mock-llm` (key required); plus three real hosted adapters (`fal`, `replicate`, `higgsfield`, key required) whose served models come from the catalog. Each definition carries a `verification` (`mock` / `contract` / `live`) surfaced as a UI badge. The engine caches one provider instance per id and rebuilds it only when its key changes.
- **Job engine** (`apps/server/src/jobs/`, ADR-010). A SQLite-backed queue polled on an injectable clock: per-provider concurrency, FIFO ordering, retryable-only exponential backoff, cancel, and boot-time crash recovery that re-queues any job left running. Every state change broadcasts the full `Job` over SSE at `/api/events`.
- **Asset store** (`apps/server/src/assets/`). Content-addressed disk store (`data/assets/<hash[:2]>/<sha256>.<ext>`): identical bytes share one file and one `sharp` WebP thumbnail, each save keeps its own row for job linkage, 50 MB size limit, and a traversal guard on every path.
- **API surface.** `/api/providers` (list, configure key, delete key, test), `/api/models`, `/api/jobs` (create, list, get, cancel), `/api/assets` (list, file, thumbnail, favorite, delete, reference upload), and `/api/events` (SSE). The Providers page renders a card per provider with write-only key entry, a test-connection button, and status + verification badges; the Studio page runs a Demo generation end-to-end through this engine.

## Hosted providers, Studio, and onboarding (Phase 5)

- **Hosted adapters** (`packages/providers/src/hosted/`, ADR-011). `HostedProvider` is a shared base (credential guard, auth header, timeouts, result-URL→bytes download); `FalProvider`, `ReplicateProvider`, and `HiggsfieldProvider` own the provider-specific submit/poll/cancel paths. One `http.ts` maps every transport failure to the typed taxonomy so retry/cancel behave identically. Higgsfield uses a key pair (`id:secret`) and a signed storage URL for references; Replicate sends references as data URIs. No SDK is bundled. A shared contract suite runs each adapter against undici `MockAgent` (`disableNetConnect()`), and an opt-in `pnpm test:live` suite runs only when keys are present. Replicate and fal.ai are doc-verified; Higgsfield is partially verified (auth/poll/cancel/status confirmed, body + upload UNVERIFIED) — see REFERENCES.md.
- **Studio** (`apps/web/src/pages/studio.tsx`, `components/studio/`, `lib/use-studio*.ts`, ADR-012). Image/Video modes, a prompt dock, a model picker with hardware-fit and verification badges, and a param form generated from each model's catalog Zod/JSON-schema params. Aspect/duration/seed/batch, reference drag-drop, a cost hint, and live SSE progress cards surround a gallery (search/favorites/sort, two-up compare, keyboard lightbox, favorite/download/reuse/delete) backed by persisted history. Delete is deferred with a 5 s Undo; favorite is optimistic with rollback. Ctrl/Cmd+Enter submits; settings persist to `localStorage`.
- **First-run wizard** (`components/onboarding/`, `lib/onboarding.ts`, `lib/use-demo-generation.ts`). Auto hardware scan → "Try a demo" → "Generate" (a real zero-key Mock job) → "Open Studio": a first generation in ≤3 clicks. Hosted/local paths route to Providers/System; Skip/Escape dismiss; the flag persists and Settings can replay the tour.
- **Error UX** (`lib/provider-error.ts`). `describeError(code, detail)` maps the taxonomy (and server `VALIDATION_ERROR`) to a plain-language `{title, message, action, actionLabel}` — fix-key / retry / switch-model / none — with detail reduced to one bounded line so no stack or credential echo reaches the UI. Progress cards and the wizard demo share it; jobs carry a persisted `errorCode` to drive it.

## Local ComfyUI bridge and LLM helper (Phase 6)

- **ComfyUI client** (`packages/providers/src/comfyui/`, ADR-013). A thin typed `ComfyClient` (Node `fetch`) and `ComfySocket` (`ws`) over the documented server routes (`/system_stats`, `/object_info`, `/upload/image`, `/prompt`, `/history`, `/view`, `/interrupt`, `/queue`, `/ws`). Every response is Zod-validated with non-strict schemas; unknown WebSocket events are ignored. `discover` reports version/devices/nodes/models; `preflight` resolves a template's required nodes and model files and names exactly what is missing and where to put it; `outputs` maps history files to Assets; `tracker` follows execution events and reconnects. The only third-party imports are `ws` and `zod` — a workspace-scanning test proves no ComfyUI code is bundled or imported (ADR-002).
- **Workflow templates** (`packages/workflows`). Four starters (SD 1.5 t2i/i2i, Wan 2.2 t2v/i2v) as API-format JSON, each paired with a params map (node id, input, type, constraints). The injection engine validates strictly (unknown node/field is a hard error), randomizes seeds, and uploads reference images. Each template declares a VRAM/RAM requirement for the fit engine and is marked `unverified` until the real-GPU pass in `docs/TESTING-LOCAL.md`. ComfyUI catalog entries are derived from their template so the form, server params check, and injection can never disagree.
- **LLM helper** (`packages/providers/src/llm/`). `OpenAICompatibleProvider` (kind `llm`) calls any OpenAI-compatible `/chat/completions` + `/models` endpoint (Ollama, LM Studio, vLLM, hosted). Enhancement is synchronous, so submit/poll/cancel are unsupported. System prompts are editable files (`apps/server/prompts/enhance-{image,video}.md`); Studio's "Enhance prompt" shows a before/after view and only replaces the prompt on accept.
- **Server wiring** (`apps/server/src/routes/comfy.ts`, `llm.ts`, `providers/settings.ts`). `GET /api/comfyui/status` (discovery + install guide when unreachable), `POST /api/comfyui/preflight`, `GET/PUT /api/providers/:id/settings`, and `POST /api/llm/enhance`. Connection settings (`baseUrl`, `model`, `authHeaderName`) are stored separately from secrets; every base URL passes the SSRF guard and clients refuse redirects. The engine caches one provider per id and disposes the old socket when key/settings change.
- **UI** (`apps/web/src/components/providers/comfy-panel.tsx`, `components/studio/prompt-enhancer.tsx`). A local ComfyUI panel shows connection settings, version/devices/nodes, per-template readiness with actionable missing-file guidance, and an install guide when unreachable. Local models carry hardware-fit badges like any other local model.
- **Fake server** (`packages/fake-comfyui`). A recorded HTTP/WebSocket replay server (configurable models, missing nodes, latency, auth, failures) backs the full-run, disconnect/reconnect, cancel, preflight, and LLM tests. **All ComfyUI runtime behavior is proven only against this fake server, not real hardware.**

## Security posture (summary)

Server binds 127.0.0.1; Host-header allow-list plus per-session token; API keys are write-only and masked in the UI; no secrets in git, logs, or API responses; subprocesses spawn with argument arrays, never shell strings; uploads are validated and size-limited; every input-derived path has a traversal guard and every user-supplied URL an SSRF guard.

## Theming

Tailwind v4 + shadcn/ui design tokens. Dark/light modes; accent themes Pink, Gold, MinKai Green, Violet, Ocean, Mono. Theme definitions live in packages/ui.
