# MinKai — Architecture

> Your models. Your keys. Your machine.

MinKai is an open-source, local-first generative image/video studio by Vansh Dhawan (Vecesta.co). Phases 1–6 provide the pnpm monorepo, shared Zod contracts, secured Fastify server with SQLite and SSE, themeable app shell, hardware fit guidance, provider framework, encrypted key vault, model catalog, job engine, content-addressed assets, hosted adapters, Studio, onboarding, local ComfyUI bridge, and OpenAI-compatible prompt enhancement.

Phase 7 adds the versioned Canvas graph contract, compiler, per-node cache, and server runner, then completes the interactive editor, project CRUD/import/export, the Studio bridge, and the 200-node performance gate (p95 under 32 ms). Phase 8 adds publishable Apps, seven original Demo-ready built-ins, persistent presets, data-driven cinema controls, safe preview-first App import/export, and a unified Library. Demo generation runs through the real job engine with the deterministic Mock provider and requires no keys or real network calls. ComfyUI behavior is proven only against a fake replay server, not real hardware (docs/TESTING-LOCAL.md). Phase 9/Step 8b adds the Tauri 2 desktop shell (`apps/desktop`) that launches the server as a bundled Node sidecar and serves the Studio SPA from the same loopback process.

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
| Node graph | @xyflow/react (v13)                                     |
| Testing    | Vitest, Testing Library, Playwright (from Phase 9), axe |

## Repository layout

```
apps/
  web/               # React + Vite client: Studio, Canvas, Apps, Settings
  server/            # Fastify API, binds 127.0.0.1; also serves the built web SPA in production
  desktop/           # Tauri 2 shell: window host, sidecar lifecycle, master-key bootstrap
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
- **packages/workflows** holds the ComfyUI starter templates (API-format JSON + a params map per template), the strict injection engine, and the pure Canvas graph compiler. The compiler validates typed ports, detects cycles, produces topological waves for parallel branches, and keys per-node cache entries from stable input hashes.
- **SQLite + Drizzle** stores settings, write-only key material (encrypted envelopes), workflows, projects, apps, presets, the job queue, and asset metadata under `data/` (gitignored). Generated asset bytes live on disk in a content-addressed store under `data/assets/`.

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

## Canvas graph execution and editor (Phase 7)

- **Graph contract** (`packages/shared/src/graph.ts`). Schema version 2 defines Prompt, Image Input, Model, Enhance Prompt, Upscale, Video, Preview, and Output nodes with typed text/image/video/number/seed ports. Connections are type-checked, unknown versions fail clearly, and the migration hook provides the v1→v2 path.
- **Compiler** (`packages/workflows/src/compile.ts`). Pure graph→plan compilation produces stable topological waves, rejects cycles and incompatible ports, and derives per-node cache keys from canonical inputs so unchanged branches are not submitted again.
- **Runner** (`apps/server/src/canvas/`, `routes/canvas.ts`). Run-all and run-selected execute through the existing job engine with per-node status, values, asset IDs, cancellation, and skip-on-failure for downstream nodes.
- **Editor and projects.** The `@xyflow/react` editor provides typed connections, undo/redo, clipboard, multi-select, snapping, minimap, node search, keyboard shortcuts, and revisioned autosave. Projects support create/open/duplicate/delete plus validated, size-limited JSON import/export; the Library surfaces open, duplicate, export, and delete. Studio's "Open in Canvas" builds an equivalent graph and opens a new project without overwriting anything.
- **Performance gate.** `/dev/canvas-bench?n=200` mounts the real node types and measures 30 pan/zoom plus 30 drag frames after a 15-cycle warm-up. `tests/e2e/canvas-bench.spec.ts` and `scripts/benchmark-canvas.mjs` enforce p95 under 32 ms in Chromium and Firefox; `pnpm perf` runs the browser gate and exits non-zero on failure. See [PERFORMANCE.md](PERFORMANCE.md).

## Apps, presets, cinema controls, and Library (Phase 8)

- **Publish as App** (`components/studio/publish-app-panel.tsx`, `lib/publish-app.ts`). Studio exposes selected graph parameters as labelled fields with defaults, constraints, and help text. The portable App references a version-2 graph; local-reference setups are rejected because App files do not bundle asset bytes.
- **App contract and runner** (`packages/shared/src/apps.ts`, `apps/server/src/apps/`, `components/apps/`). App files are strict, data-only JSON with at most 20 fields. The server applies validated values to a cloned graph and calls the same `CanvasRunner` and job engine used by Canvas. The browser renders the generated form, polls typed run status, cancels active runs, and displays per-node results and Assets.
- **Built-ins** (`apps/server/src/apps/builtins.ts`). Seven original Apps ship with two or three fields: Cinematic Shot, Product Photo, Portrait Studio, Motion Study, Storyboard Panels, Style Remix, and Cover Concept. Every default form runs in zero-key Demo mode; Motion Study explicitly returns a representative frame rather than claiming a playable Demo video.
- **Safe import/export.** `.minkai-app.json` is capped at 512 KiB and validated in the browser and server. Malformed JSON, executable-looking text, unsafe keys, non-plain values, non-finite numbers, invalid defaults, and unknown versions are rejected. Import always previews the exact metadata, form/defaults, execution waves, model/provider/capabilities, and graph counts before an explicit Add App action.
- **Presets** (`packages/shared/src/presets.ts`, `apps/server/src/routes/presets.ts`, Studio/Library panels). A versioned preset stores the effective prompt, model, params, tags, favorite state, and optional 32-bit seed. Search, favorites, Studio restoration, and validated import/export are persisted locally.
- **Cinema controls** (`packages/shared/src/cinema.ts`, `cinema-compiler.ts`, `cinema-rules/*.json`). Shot type, lens/focal length, aperture, camera movement, lighting, and mood compile in stable order into bounded prompt fragments. Zod-validated JSON rule files for SD 1.5, SDXL, Flux, Wan, and generic families keep phrasing editable without code changes; snapshot tests pin each family's output.
- **Library** (`apps/web/src/pages/library.tsx`, `components/library/`). Apps, Presets, Projects, and Assets load in parallel and share one search box. Asset captions use related job prompt/model metadata; presets and assets support favorite/delete and presets support import/export and Use in Studio.

## Desktop runtime (Tauri 2 + Node sidecar, Step 8b)

```
minkai-desktop.exe (Tauri 2 shell, ~2 MB Rust binary; no web code bundled)
   │  creates per-user master.key (first run, 0600 / user-only DACL)
   │  spawns: <install>/app/node.exe apps/server/dist/main.js
   │           HOST=127.0.0.1 PORT=0 SERVE_WEB=1 WEB_ORIGIN=auto
   │           DATA_DIR=%APPDATA%\com.minkai.desktop MINKAI_MASTER_KEY=<key>
   ▼
bundled Node sidecar (single process)
   ├─ Fastify /api/* + SSE on 127.0.0.1:<ephemeral>
   ├─ static Studio SPA (apps/web/dist, SPA fallback, production CSP)
   └─ SQLite + encrypted key vault under DATA_DIR
   │  stdout: MINKAI_READY {"host":"127.0.0.1","port":<n>}  (30 s timeout)
   ▼
WebView2 window navigates to http://127.0.0.1:<n>/ (same-origin API, SSE, bootstrap)
```

- **One server process.** The shell never serves web assets over Tauri's custom protocol in production; it only shows a minimal local placeholder (CSP `default-src 'none'; style-src 'unsafe-inline'`) and a `data:` URL error page if the sidecar fails to become ready. The webview then loads the SPA from the same loopback origin as `/api/*`, so `WEB_ORIGIN=auto` pins CORS and `/api/bootstrap` Origin checks to the already Host-validated loopback host and ephemeral port.
- **Packaging.** `scripts/desktop.mjs` builds workspace libraries, server, and web, runs `pnpm deploy --prod --node-linker=hoisted` for a real-file production tree, copies the current Node runtime and staged app under `apps/desktop/src-tauri/resources/app`, and bundles it as a Tauri resource. `pnpm desktop:build` produces only the Windows NSIS installer on Windows; installers contain no `data/`, keys, or model weights.
- **Lifecycle.** On Windows the sidecar is assigned to a Job Object with `JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE` and spawned with `CREATE_NO_WINDOW`; Unix uses `setsid` + `kill(-pid, SIGKILL)` and Linux adds `PR_SET_PDEATHSIG`. Tauri’s single-instance plugin focuses the existing window instead of starting a second sidecar. See ADR-017.
- **Master key.** Generated with OS randomness on first run as `<DATA_DIR>/master.key` (64 hex chars), created exclusively, restricted to the current user, reused on every later launch, and never logged; a malformed existing key fails startup rather than silently regenerating. See ADR-017.

## Security posture (summary)

Server binds only to loopback; Host-header allow-list plus per-session token; API keys are write-only and masked in the UI; no secrets in git, logs, or API responses; subprocesses spawn with argument arrays, never shell strings; uploads are validated and size-limited; every input-derived path has a traversal guard. Hosted-provider URLs use a public-only SSRF policy, explicitly local providers may use private LAN targets, and provider HTTP requests refuse redirects. The test-linked checklist is in [SECURITY.md](SECURITY.md).

## Theming

Tailwind v4 + shadcn/ui design tokens. Dark/light modes; accent themes Pink, Gold, MinKai Green, Violet, Ocean, Mono. Theme definitions live in packages/ui.
