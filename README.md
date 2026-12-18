<p align="center">
  <img src="assets/brand/banner.svg" alt="MinKai — Your models. Your keys. Your machine." width="100%">
</p>

<h1 align="center">MinKai</h1>

<h3 align="center">Your models. Your keys. Your machine.</h3>

<p align="center">
  🌐 <strong>Live site &amp; one-click desktop download:</strong>
  <a href="https://vecesta-co.github.io/MinKai/">https://vecesta-co.github.io/MinKai/</a>
</p>

<p align="center">
  <strong>A local-first generative image &amp; video studio — open source, privacy-first, bring-your-own-compute.</strong>
</p>

<p align="center">
  By <a href="https://vecesta.co"><strong>Vansh Dhawan</strong></a>, Founder, <a href="https://vecesta.co">Vecesta.co</a> · 2026
</p>

<p align="center">
  <img alt="Version" src="https://img.shields.io/badge/version-v0.1.0--alpha-orange?style=flat-square">
  <img alt="License" src="https://img.shields.io/badge/license-Apache--2.0-blue?style=flat-square">
  <img alt="Tests" src="https://img.shields.io/badge/tests-936%20passing-brightgreen?style=flat-square">
  <img alt="E2E" src="https://img.shields.io/badge/e2e-42%20passing-brightgreen?style=flat-square">
  <img alt="Platforms" src="https://img.shields.io/badge/platform-Windows%20%7C%20Linux-blue?style=flat-square">
  <img alt="macOS planned" src="https://img.shields.io/badge/macOS-planned-lightgrey?style=flat-square">
</p>
<p align="center">
  <img alt="Built with Tauri 2" src="https://img.shields.io/badge/built%20with-Tauri%202-blue?style=flat-square">
  <img alt="No telemetry" src="https://img.shields.io/badge/privacy-no%20telemetry-brightgreen?style=flat-square">
  <img alt="Code style Prettier" src="https://img.shields.io/badge/code%20style-Prettier-ff69b4?style=flat-square">
  <img alt="Status alpha" src="https://img.shields.io/badge/status-alpha-yellow?style=flat-square">
</p>

<p align="center">
  <a href="#quick-start">Quick start</a> ·
  <a href="#screenshots">Screenshots</a> ·
  <a href="#features">Features</a> ·
  <a href="#what-works--what-doesnt">Status</a> ·
  <a href="docs/README.md">Docs</a> ·
  <a href="https://vecesta-co.github.io/MinKai/">Live site</a> ·
  <a href="https://github.com/Vecesta-co/MinKai/issues">Issues</a> ·
  <a href="#contributing">Contributing</a>
</p>

---

## What is MinKai

MinKai is an open-source, local-first studio for generating images and video
with the models and compute you choose. It is a React + Vite workspace backed by
a loopback-only Fastify server, a SQLite job engine, an encrypted local key
vault, and a versioned Canvas graph — wrapped in an optional Tauri 2 desktop
shell.

No account. No telemetry. No bundled model weights. The built-in Mock providers
run the whole first-run flow with zero keys, zero GPU, and zero network calls.
When you want real output, connect a hosted API with your own key, a local
ComfyUI instance, or an OpenAI-compatible LLM for prompt enhancement. Keys are
write-only and encrypted at rest with AES-256-GCM; the UI only ever sees a
masked last-4 value.

MinKai is **pre-alpha** (`v0.1.0-alpha`). This README is deliberately explicit
about what is verified and what is not — see
[What works & what doesn't](#what-works--what-doesnt).

## Screenshots

Real captures of the running MinKai app (1440×900 @ 2×, dark theme, "MinKai
Green" accent). No mockups.

| Studio                                                                                                            | Canvas                                                                                           |
| ----------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| ![Studio: prompt, model picker, parameters, and generated images in the gallery](assets/screenshots/studio.png)   | ![Canvas: a runnable Studio graph with all three nodes succeeded](assets/screenshots/canvas.png) |
| **Library**                                                                                                       | **Apps**                                                                                         |
| ![Library: unified search over Apps, Presets, Projects, and Assets](assets/screenshots/library.png)               | ![Apps: seven built-in Demo-ready workflow Apps](assets/screenshots/apps.png)                    |
| **Providers**                                                                                                     | **First-run onboarding**                                                                         |
| ![Providers: saved Mock Hosted API key shown masked with last-4, Connection OK](assets/screenshots/providers.png) | ![First-run wizard: automatic hardware scan and Try a demo](assets/screenshots/onboarding.png)   |
| **System**                                                                                                        | **Settings**                                                                                     |
| ![System: detected hardware, GPU fit tier, and model fit guidance](assets/screenshots/system.png)                 | ![Settings: appearance modes and accent themes](assets/screenshots/settings.png)                 |

### Real output from the local pipeline

Both images below are **real outputs** from MinKai's local ComfyUI pipeline on
the Anima Base v1 + SnapRef template — **CPU mode on a GT 730 / 8 GB RAM**, the
slow path, not the fast path.

| Text-only path (bypass)                                                                                             | Reference path (SnapRefSimple active)                                                                                                                    |
| ------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ![Real text-only output: 1024x1024, 30 steps, seed 42](assets/screenshots/output-text-only.png)                     | ![Real reference-path output: 512x512, 5 steps, seed 42](assets/screenshots/output-reference.png)                                                        |
| **1024×1024 · 30 steps · seed 42 · ~2 h 22 m** on CPU. The SnapRef node is bypassed (`KSampler model <- ["1", 0]`). | **512×512 · 5 steps · seed 42 · ~19 min 57 s** on CPU. Node `10` (`SnapRefSimple`) is active (`KSampler model <- ["10", 0]`) with an uploaded reference. |

Test and e2e screens in the gallery above ran on the zero-key Mock providers;
the two output images came from the real local pipeline. Full evidence is in
[docs/RELEASE.md](docs/RELEASE.md).

## Quick start

### A. Desktop app (Windows x64)

The Windows installer is built with `pnpm desktop:build` as an unsigned NSIS
package (~39 MiB) and bundles the server, web app, and Node runtime — no
ComfyUI, no model weights, no user data.

> **Download:** [MinKai_0.0.0_x64-setup.exe](https://github.com/Vecesta-co/MinKai/releases/download/v0.1.0-alpha/MinKai_0.0.0_x64-setup.exe)
> (Windows x64 installer) or open the [live site](https://vecesta-co.github.io/MinKai/).
> All builds are listed under [Releases](https://github.com/Vecesta-co/MinKai/releases/latest);
> to build it yourself, run `pnpm desktop:build` (see [Commands](#commands)).

ComfyUI and model files are separate, user-supplied pieces. See
[Local model setup](#local-model-setup-anima--snapref) and the Windows install
steps in [docs/RELEASE.md](docs/RELEASE.md#install-instructions-windows-x64).

### B. Run from source

Requirements: **Node 24+** (`.nvmrc` pins 24), **pnpm 12** (`packageManager`
pins 12.18.0), and Git.

```sh
git clone https://github.com/Vecesta-co/MinKai.git
cd minkai
pnpm install
pnpm dev
```

- Web UI: <http://127.0.0.1:5173>
- API server: <http://127.0.0.1:8787> by default (health at `/api/health`)

On first launch the welcome wizard scans your hardware and offers a zero-key
demo. Click **Try a demo → Generate → Open Studio** and you have a first
generation without any provider or model setup. The default preview build
(`pnpm dev`) runs the Vite app at `http://127.0.0.1:5173`; the server binds
loopback only.

## How it works

MinKai has one local server process and one React UI. The server owns SQLite,
the encrypted key vault, the job engine, the Canvas runner, the asset store, and
the provider registry. Nothing leaves the machine except the provider calls you
configure.

```mermaid
flowchart LR
  User(["User"]) --> UI["Web UI (React + Vite)<br/>Studio, Canvas, Apps, Library, Providers, System, Settings"]
  UI -->|"HTTP /api/* + per-session token"| API["Fastify API<br/>127.0.0.1 / ::1 loopback only"]
  UI <-->|"SSE /api/events"| API

  subgraph Server["Local server process"]
    API --> Engine["Job Engine"]
    API --> Vault["Key Vault<br/>AES-256-GCM"]
    API --> Runner["Canvas Runner + graph compiler"]
    API --> Registry["Provider Registry"]
    API --> Catalog["Model catalog + hardware probe"]
    Engine --> DB[("SQLite")]
    API --> DB
    Vault --> DB
    Runner --> Engine
    Engine --> Registry
    Engine --> Assets["Asset Store<br/>content-addressed files + WebP thumbnails"]
    API --> Assets
  end

  Registry --> Mock["Mock providers<br/>mock-hosted, mock-local, mock-llm"]
  Registry --> Comfy["ComfyUI (local)<br/>HTTP + WebSocket"]
  Registry --> Hosted["Hosted APIs<br/>fal, Replicate, Higgsfield"]
  Registry --> LLM["OpenAI-compatible LLM"]
```

- **Studio** creates a job (`POST /api/jobs`); the job engine polls the chosen
  provider, stores the output as a content-addressed asset with a WebP
  thumbnail, and broadcasts progress over Server-Sent Events (`/api/events`,
  replayable with `Last-Event-ID`).
- **Retries and recovery:** retryable provider failures are re-queued with
  exponential backoff (3 attempts, 500 ms base, 30 s cap); per-provider
  concurrency limits apply; on boot, jobs left `running` are re-queued with
  their `providerJobId` cleared.
- **Canvas** compiles a typed v2 node graph into topological waves with stable
  per-node cache keys, then runs all or selected nodes (plus upstream) through
  the same job engine, with cancel and skip-on-failure.
- **Providers** implement one `Provider` interface — Mock, local ComfyUI,
  OpenAI-compatible LLM, and hosted adapters for fal, Replicate, and
  Higgsfield. Hosted URLs use a public-only SSRF policy and refuse redirects;
  local providers keep LAN access without metadata/link-local targets.
- **The vault** encrypts each API key with AES-256-GCM (random 12-byte IV,
  auth tag stored with the ciphertext). The 32-byte master key comes from
  `MINKAI_MASTER_KEY` or a user-only `master.key` file in the data directory.
  Keys are write-only through the API; responses only carry a masked last-4.

### Desktop topology

`apps/desktop` is a thin Tauri 2 shell. It loads or creates the master key,
spawns the bundled Node sidecar on `127.0.0.1` with an ephemeral port, waits for
the `MINKAI_READY` handshake line, and navigates the webview to the loopback
origin. Closing the window (or the shell crashing) kills the sidecar through a
Windows Job Object or Unix process group, and a single-instance plugin prevents
a second server from starting.

```mermaid
flowchart TD
  Launch["Launch minkai-desktop.exe (Tauri 2)"] --> Single{"Another instance running?"}
  Single -->|"yes"| Focus["single-instance plugin focuses existing window"]
  Single -->|"no"| Key["master_key::load_or_create<br/>master.key in app data dir<br/>0600 / user-only Windows DACL"]
  Key --> Spawn["Spawn bundled node.exe apps/server/dist/main.js<br/>HOST=127.0.0.1 PORT=0 SERVE_WEB=1 WEB_ORIGIN=auto<br/>DATA_DIR=app data dir MINKAI_MASTER_KEY=key"]
  Spawn --> Server["Node sidecar (Fastify)<br/>static SPA + /api/* + SSE on 127.0.0.1:ephemeral"]
  Server -->|"stdout MINKAI_READY {host, port}"| Ready{"Ready within 30 s?"}
  Ready -->|"no"| Error["Show local data: error page"]
  Ready -->|"yes"| Webview["WebView window navigates to http://127.0.0.1:port/"]
  Webview --> Server
  Server --> Data[("SQLite + vault + assets in app data dir")]
  Spawn -.->|"Windows: Job Object KILL_ON_JOB_CLOSE + CREATE_NO_WINDOW"| Cleanup["Shell exit or crash kills sidecar tree"]
  Server -.->|"Unix: setsid + kill(-pid, SIGKILL); Linux PR_SET_PDEATHSIG"| Cleanup
```

More diagrams — generation data flow, Canvas execution, job lifecycle, provider
abstraction, database schema, onboarding flow, and the vault key-handling flow —
live in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) and
[docs/SECURITY.md](docs/SECURITY.md).

## Features

**Studio**

- Model picker with hardware-fit badges (runs well / runs slow / won't fit),
  schema-driven parameter forms, aspect ratio, duration, batch count, and seed
  controls.
- Prompt and negative prompt, reference image upload, cinema controls (shot
  type, lens, aperture, movement, lighting, mood), and **Enhance prompt** via
  an OpenAI-compatible LLM.
- Progress cards with cancel and retry, plain-language error guidance, a
  gallery with lightbox, compare view, favorites, search, sort, reuse settings,
  save preset, and publish as App.
- **Open in Canvas** turns the current Studio setup or a gallery item into a
  runnable Canvas project without overwriting existing work.

**Canvas**

- Typed version-2 graph contract, pure compiler with cycle/connection checks,
  topological waves, and stable per-node cache keys.
- Server-side runner with Run All, Run Selected (selection plus upstream
  closure; other nodes skipped), per-node status, cancel, and skip-on-failure.
- Interactive `@xyflow/react` editor: node palette, typed connections, undo/redo,
  clipboard, multi-select, snapping, minimap, keyboard shortcuts, revisioned
  autosave, and project create/open/duplicate/delete plus validated JSON
  import/export.

**Apps**

- Seven built-in Demo-ready workflow Apps: Cinematic Shot, Product Photo,
  Portrait Studio, Motion Study, Storyboard Panels, Style Remix, and Cover
  Concept. They run with zero keys on the Mock providers.
- Publish a graph from Studio as a labelled, constrained form; import and
  export apps as size-limited, preview-first JSON (`.minkai-app.json`).

**Presets and Library**

- Persistent presets with search, tags, favorites, Studio restoration, and
  validated JSON import/export.
- Unified Library search across Apps, Presets, Projects, and Assets, with open,
  duplicate, export, and delete actions.

**Providers**

- Zero-key Mock providers (`mock-hosted`, `mock-local`, `mock-llm`) for demos
  and tests.
- Local **ComfyUI** bridge over HTTP + WebSocket with discovery, preflight with
  actionable missing-model guidance, reference uploads, and templates for
  SD 1.5, Wan 2.2, and Anima Base v1 + SnapRef.
- Hosted adapters for **fal**, **Replicate**, and **Higgsfield** (contract
  tested, not live-tested).
- **OpenAI-compatible LLM** endpoint for prompt enhancement, including local
  servers such as Ollama or LM Studio.

**Vault**

- AES-256-GCM encrypted keys at rest, write-only API, masked last-4 display,
  master-key rotation support, and key redaction in logs and errors (locked by
  a canary-key leak test).

**Hardware awareness**

- Cross-platform CPU/RAM/GPU/VRAM detection, fit guidance, live stats chip, and
  CPU-only fallback guidance.

**Privacy and security**

- Loopback-only binding (`127.0.0.1` / `::1`), Host allow-list, Origin/CORS
  checks, per-session mutation token, public-only SSRF policy for hosted
  providers, redirect refusal, upload sniffing and size limits, path-traversal
  guards, and a strict production CSP without `'unsafe-eval'`.
- No accounts, no telemetry, no cloud sync. Data lives in your local data
  directory (SQLite, assets, `master.key`).

**Themes and UX**

- Light, dark, and system modes; six accent themes (Pink, Gold, MinKai Green,
  Violet, Ocean, Mono); command palette; toasts; responsive shell; accessible
  components.

**Desktop**

- Tauri 2 shell with bundled Node sidecar, persistent user-protected master
  key, single-instance focus, and process-tree cleanup. Windows x64 NSIS
  installer built and smoke-tested; unsigned.

## What works & what doesn't

MinKai is honest about its alpha status. See
[docs/RELEASE.md](docs/RELEASE.md) for full evidence and
[docs/KNOWN-ISSUES.md](docs/KNOWN-ISSUES.md) for the defect ledger.

**Verified**

| Area                       | Evidence                                                                                                                                                           |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Linux application checks   | **VERIFIED** — Kali VM (Node 26.15.1, pnpm 12.18.0): `pnpm check` passed **936/936 twice**, all gates green                                                        |
| Windows application checks | `pnpm check` **936/936**; e2e **42/42** in Chromium and Firefox; performance budgets pass                                                                          |
| Windows x64 desktop        | Tauri NSIS installer (`MinKai_0.0.0_x64-setup.exe`, ~39 MiB) built, installed, smoke-tested; master-key persistence and cleanup verified                           |
| Local generation on CPU    | Real Anima Base v1 text-only output at 1024×1024 / 30 steps (~2 h 22 m) and SnapRefSimple reference run at 512×512 / 5 steps (~19 min 57 s) on a GT 730 / 8 GB RAM |
| Security controls          | Key-leak gate, loopback binding, Host/Origin checks, SSRF guard, upload/path guards, strict CSP — each covered by automated tests                                  |
| Zero-key demo              | Onboarding demo, Mock providers, Studio → Canvas flow, and seven built-in Apps run offline                                                                         |

**Not verified, deferred, or not built yet**

- **GPU reference-generation quality** — CPU plumbing and SnapRefSimple
  execution are verified; GPU quality needs a real GPU pass.
- **SD 1.5 and Wan 2.2 templates on real hardware** — the code and fake-server
  tests exist; the manual real-hardware pass in
  [docs/TESTING-LOCAL.md](docs/TESTING-LOCAL.md) is still pending for them.
- **macOS desktop** — deferred (needs a public remote for CI).
- **Linux desktop installer** — Linux application checks are verified, but the
  WebKitGTK + Rust desktop build has not been attempted.
- **Live hosted provider APIs** — fal, Replicate, and Higgsfield adapters are
  contract-tested only; no live keys were used.
- **Installer signing / notarization** — not done; the Windows installer is
  unsigned. There is no auto-update.
- **Video models** — future work. The Motion Study Demo App returns a
  representative frame, not a playable clip.
- **Bundled model weights** — never. MinKai does not bundle or download model
  weights, and Anima / SnapRef weights are non-commercial.

## Bring your own compute

MinKai deliberately does not ship a model runtime or weights. Pick any mix:

- **Hosted APIs with your keys** — add a fal, Replicate, or Higgsfield key on
  the Providers page. The key goes straight into the local encrypted vault and
  is only ever shown back as a masked last-4. Hosted adapters refuse redirects
  and default to public-only SSRF targets.
- **Local ComfyUI** — point MinKai at a ComfyUI server on the same machine (or
  LAN) at `http://127.0.0.1:8188`. MinKai talks to it over HTTP and WebSocket
  only; it never links, copies, or bundles ComfyUI code. Discovery and
  preflight tell you exactly which model files or custom nodes are missing.
- **OpenAI-compatible LLM** — connect any compatible endpoint (for example
  Ollama or LM Studio) to power **Enhance prompt** in Studio.
- **Zero-key Mock providers** — explore the studio, Canvas, Apps, and Library
  with deterministic local placeholders and no network access.

## Local model setup (Anima + SnapRef)

The Anima Base v1 + SnapRef template (`anima-snapref-local`) is the path with
recorded real output. Everything here is user-supplied: MinKai bundles and
downloads no weights.

1. Install and start [ComfyUI](https://github.com/comfyanonymous/ComfyUI) on
   loopback (`python main.py --listen 127.0.0.1 --port 8188`).
2. Place these four files under ComfyUI's `models/` folder (exact paths matter —
   preflight names the file and folder if one is missing):
   - `models/diffusion_models/anima-base-v1.0.safetensors`
   - `models/text_encoders/qwen_3_06b_base.safetensors`
   - `models/vae/qwen_image_vae.safetensors`
   - `models/loras/snapref_v3.safetensors`
3. Copy the `comfyui_nodes/snapref` folder from
   <https://github.com/ArcAnima/SnapRef> into `ComfyUI/custom_nodes/snapref`,
   then restart ComfyUI.
4. In MinKai, open **Providers → Local ComfyUI**, check the connection, and run
   preflight for `anima-snapref-local`. It must report **5/5** checks with no
   missing nodes or models.
5. Select the Anima + SnapRef model in Studio. Leave the reference empty for
   the text-only bypass, or attach a reference image to run with
   `SnapRefSimple` active.

```mermaid
flowchart LR
  Studio["Studio: select Anima Base v1 + SnapRef<br/>(anima-snapref-local)"] --> Req["POST /api/jobs"]
  Req --> Engine["JobEngine -> ComfyUIProvider"]
  Engine --> Inject["injectParams into anima-snapref-local template"]
  Inject --> HasRef{"Reference image attached?"}
  HasRef -->|"yes"| Upload["Upload image to ComfyUI<br/>SnapRefSimple (node 10) reference set"]
  HasRef -->|"no"| Bypass["bypassReferenceNode<br/>KSampler model <- [1, 0]"]
  Upload --> Graph["Workflow: UNETLoader (1), CLIPLoader (2), VAELoader (3),<br/>EmptyLatentImage (4), CLIPTextEncode (6/7), SnapRefSimple (10),<br/>KSampler (5, model <- 10), VAEDecode (8), SaveImage (9)"]
  Bypass --> Graph2["Workflow: KSampler (5, model <- UNETLoader 1)<br/>SnapRefSimple bypassed"]
  Graph --> Comfy["ComfyUI HTTP /prompt + WebSocket progress + /history"]
  Graph2 --> Comfy
  Comfy --> Output["/view output bytes -> AssetStore -> asset in Studio gallery"]
```

> **License warning:** Anima Base v1 and SnapRef v3 weights are
> **non-commercial**. MinKai does not bundle, redistribute, or download them;
> obtaining them and using them within their licenses is your responsibility.
> ComfyUI is GPL-3.0 and runs only as a separate process over HTTP/WebSocket.

The full real-hardware checklist for every starter template (SD 1.5, Wan 2.2,
Anima + SnapRef) and the LLM helper is in
[docs/TESTING-LOCAL.md](docs/TESTING-LOCAL.md).

## Hardware requirements

MinKai itself runs on modest hardware — the web UI, server, and Mock providers
run on any current laptop. Local generation is where hardware matters:

| Tier                   | Hardware                                   | What to expect                                                                                                                                                 |
| ---------------------- | ------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Minimum (CPU fallback) | GT 730-class GPU, 8 GB RAM                 | Works, but slow: ~2.5 h per 1024×1024 / 30-step image (~5 min/step); a 512×512 / 5-step reference run took ~20 min                                             |
| Recommended            | NVIDIA RTX 3060 12 GB or better, 16 GB RAM | Realistic local generation; the Anima + SnapRef template estimates ≥8 GB VRAM (SnapRef cached reference K/V included), 16 GB RAM, and ~6.5 GB disk for weights |

- Hosted APIs and the zero-key Mock providers need no local GPU at all.
- ComfyUI plus Python dependencies need additional disk space beyond the
  ~6.5 GB of model files.
- Actual GPU throughput has not been benchmarked in this repository; only the
  CPU outcomes above are measured. See
  [docs/RELEASE.md](docs/RELEASE.md#hardware-requirements).
- The System page detects CPU, RAM, GPU/VRAM, and storage, and labels each
  catalog model with a fit badge (runs well / runs slow / won't fit).

## Commands

Every command runs from the repository root with Node 24+ and pnpm 12.

| Command                             | What it does                                                                                                       |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `pnpm dev`                          | Build workspace libraries, start the Fastify API (`127.0.0.1:8787`) and Vite web app (`127.0.0.1:5173`)            |
| `pnpm build`                        | Build all workspace packages                                                                                       |
| `pnpm check`                        | Lint, typecheck, contrast gate, catalog check, license self-test and audit, and the full Vitest suite (936 tests)  |
| `pnpm test`                         | Build workspace libraries and run Vitest unit/integration tests                                                    |
| `pnpm test:e2e`                     | Run Playwright e2e against a fresh temp data dir and the fake ComfyUI server                                       |
| `pnpm perf`                         | Build, then check bundle-size, cold-start, and canvas performance budgets                                          |
| `pnpm lint`                         | ESLint across the repo                                                                                             |
| `pnpm typecheck`                    | Build libraries and typecheck every workspace package plus e2e tests                                               |
| `pnpm contrast`                     | WCAG AA contrast check for UI themes                                                                               |
| `pnpm format` / `pnpm format:check` | Prettier write / verify                                                                                            |
| `pnpm desktop:prepare`              | Build and stage the server, web app, Node runtime, and workspace packages for the desktop shell                    |
| `pnpm desktop:dev`                  | Stage the runtime and launch the Tauri desktop shell in dev mode                                                   |
| `pnpm desktop:build`                | Build the Windows NSIS installer at `apps/desktop/src-tauri/target/release/bundle/nsis/MinKai_0.0.0_x64-setup.exe` |

Desktop builds require Rust stable and, on Windows, the MSVC Build Tools 2022
C++ workload plus the WebView2 runtime (included with Windows 11). CI runs the
3-OS matrix from `.nvmrc` (Node 24).

## Architecture

MinKai is a pnpm monorepo:

| Path                    | Responsibility                                                                           |
| ----------------------- | ---------------------------------------------------------------------------------------- |
| `apps/web`              | React + Vite Studio, Canvas, Apps, Library, Providers, System, Settings                  |
| `apps/server`           | Fastify API on loopback, SQLite + Drizzle, job engine, vault, asset store, Canvas runner |
| `apps/desktop`          | Tauri 2 shell + Node sidecar staging (`src-tauri`)                                       |
| `packages/shared`       | Zod contracts shared across web and server                                               |
| `packages/providers`    | Provider interface, Mock, hosted adapters, ComfyUI bridge, OpenAI-compatible LLM         |
| `packages/workflows`    | Workflow compiler, injection, ComfyUI templates (SD 1.5, Wan 2.2, Anima + SnapRef)       |
| `packages/catalog`      | Model catalog with license and hardware-fit metadata                                     |
| `packages/ui`           | Design tokens, themes, and accessible UI primitives                                      |
| `packages/fake-comfyui` | Recorded HTTP/WebSocket replay server for tests and CI                                   |
| `tests/e2e`             | Playwright end-to-end suites                                                             |

For the full walkthrough — data flow, Canvas execution, job lifecycle, provider
abstraction, database schema, onboarding, and the vault — read
[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) and the decision records in
[docs/DECISIONS.md](docs/DECISIONS.md).

## Documentation

The complete index is [docs/README.md](docs/README.md).

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — system design and diagrams D1–D5, D7–D10
- [docs/DECISIONS.md](docs/DECISIONS.md) — Architecture Decision Records
- [docs/RELEASE.md](docs/RELEASE.md) — release evidence, status at a glance, install steps
- [docs/TESTING-LOCAL.md](docs/TESTING-LOCAL.md) — real-GPU / real-ComfyUI manual checklist
- [docs/SECURITY.md](docs/SECURITY.md) — security checklist, evidence, vault diagram (D6)
- [docs/KNOWN-ISSUES.md](docs/KNOWN-ISSUES.md) — defect ledger and limitations
- [docs/PERFORMANCE.md](docs/PERFORMANCE.md) — budgets and measurements
- [docs/ACCESSIBILITY.md](docs/ACCESSIBILITY.md) — axe, contrast, and keyboard evidence
- [docs/CROSS-PLATFORM.md](docs/CROSS-PLATFORM.md) — CI matrix and portability status
- [docs/BACKLOG.md](docs/BACKLOG.md) — parked ideas
- [CHANGELOG.md](CHANGELOG.md) — release history
- [REFERENCES.md](REFERENCES.md) — external sources and license verification
- [SECURITY.md](SECURITY.md) — vulnerability disclosure policy
- [SUPPORT.md](SUPPORT.md) — where to get help
- [AUTHORS.md](AUTHORS.md) — project lead and contributors
- [CITATION.cff](CITATION.cff) — how to cite MinKai

## Contributing

Contributions are welcome — code, docs, tests, and honest bug reports. Read
[CONTRIBUTING.md](CONTRIBUTING.md) first, and note the
[Code of Conduct](CODE_OF_CONDUCT.md) (Contributor Covenant v2.1).

- Run `pnpm check`, `pnpm format:check`, and (for UI/API/desktop changes)
  `pnpm test:e2e` before opening a pull request.
- Never commit API keys, model weights, build artifacts, or personal data
  paths. Security issues go through [SECURITY.md](SECURITY.md), not public
  issues.
- A flaky test is treated as a bug: fix the root cause rather than retrying
  around it.
- By contributing you agree your work is licensed under Apache-2.0 (inbound =
  outbound; no CLA).

## Security & support

- **Report a vulnerability privately:** follow [SECURITY.md](SECURITY.md). Do
  not open a public issue for security reports.
- **Get help:** [SUPPORT.md](SUPPORT.md) explains where to ask and what to
  include; questions and bug reports go to
  [github.com/Vecesta-co/MinKai/issues](https://github.com/Vecesta-co/MinKai/issues).
  This is a volunteer open-source project with no paid support or SLA.
- **Security model in brief:** loopback-only binding, Host allow-list,
  Origin/CORS checks, per-session mutation token, AES-256-GCM key vault with
  write-only API, SSRF guard for hosted URLs, upload/path-traversal guards, and
  strict production CSP. Details and test evidence:
  [docs/SECURITY.md](docs/SECURITY.md).

## License

MinKai is licensed under **Apache-2.0** — see [LICENSE](LICENSE) and
[NOTICE](NOTICE).

- **Model weights are not included.** Any weights you use with ComfyUI or an
  LLM remain under their own licenses. Anima Base v1 and SnapRef are
  non-commercial; ComfyUI is GPL-3.0 and is used only as an external process.
- Third-party dependencies are restricted to MIT / Apache-2.0 / BSD / ISC and
  audited by `pnpm license:audit`; see [REFERENCES.md](REFERENCES.md).

## Credits & attribution

**MinKai** — _Your models. Your keys. Your machine._

Created by **Vansh Dhawan**, Founder, [Vecesta.co](https://vecesta.co), 2026.
MinKai is designed, built, and maintained as an original open-source project
under Apache-2.0. Brand assets (logo, banner, favicon) are original SVGs in
[assets/brand/](assets/brand/); screenshots are real captures of the running
app.

Built with excellent open-source software, including React, Vite, Fastify,
SQLite/Drizzle, Zod, Tauri 2, `@xyflow/react`, TanStack Virtual, Tailwind CSS,
Radix UI, Lucide icons, Vitest, Playwright, and sharp. External sources and
their licenses are tracked in [REFERENCES.md](REFERENCES.md).

Local generation uses the user's own [ComfyUI](https://github.com/comfyanonymous/ComfyUI)
installation and, optionally, the SnapRef custom node from
[ArcAnima/SnapRef](https://github.com/ArcAnima/SnapRef). Neither is bundled or
redistributed by MinKai.

---

<p align="center">
  <strong>MinKai</strong> · v0.1.0-alpha · 2026-12-18 · Apache-2.0<br>
  Made by <strong>Vansh Dhawan</strong> · <a href="https://vecesta.co">Vecesta.co</a><br>
  <em>Your models. Your keys. Your machine.</em>
</p>
