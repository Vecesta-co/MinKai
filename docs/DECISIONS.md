# MinKai - Architecture Decision Records (ADR)

> Newest first. Each ADR records context, decision, and consequences.

Part of MinKai - by Vansh Dhawan / Vecesta.co. Licensed under Apache-2.0.

## ADR-018 - Documentation and attribution conventions

- **Date:** 2026-12-18
- **Status:** Accepted

**Context.** MinKai is being prepared for its first public alpha (`v0.1.0-alpha`) as an open-source repository. Before this ADR, brand assets, a consistent attribution line, screenshots, architecture diagrams, and community health files lived only in scattered places or did not exist. Readers arriving from GitHub, the README, or the static landing site need one predictable structure and one honest source of truth for what is verified.

**Decision.**

- **Attribution.** MinKai is attributed to Vansh Dhawan, Founder, Vecesta.co (2026), under Apache-2.0. The canonical form appears in `AUTHORS.md`, `NOTICE`, `LICENSE`, `package.json` (`author`), the README footer, and the site footer; documentation pages carry the one-line header `Part of MinKai - by Vansh Dhawan / Vecesta.co. Licensed under Apache-2.0.` The repository is published at `https://github.com/Vecesta-co/MinKai`, with the live site at `https://vecesta-co.github.io/MinKai/`.
- **Docs layout.** `README.md` is the flagship guide. `docs/README.md` indexes every document under `docs/`. Each `docs/*.md` page opens with a title, a one-line purpose, and the attribution line. New pages are added to the index.
- **Diagrams.** Architecture and flow diagrams are Mermaid fenced blocks embedded in Markdown (D1-D10; D6 lives in `SECURITY.md` and `docs/SECURITY.md`, D10 in `docs/TESTING-LOCAL.md` and the README). The static landing site uses a hand-maintained inline SVG equivalent so it needs no JavaScript. Diagrams are updated when the code they describe changes.
- **Images.** UI screenshots and real-output images live in `assets/screenshots/` and are mirrored to `site/assets/screenshots/`. Screenshots are real captures of the running app at 1440x900 @2x (dark theme, compressed with `sharp`); real outputs are copied unmodified except for lossless-style recompression from `reports/step-9-artifacts/`. The one-off capture utility is intentionally ignored by git and is not part of `pnpm check` or CI.
- **Community files.** `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `SECURITY.md`, `SUPPORT.md`, `CHANGELOG.md`, `CITATION.cff`, `.github/ISSUE_TEMPLATE/*`, `.github/PULL_REQUEST_TEMPLATE.md`, `.github/CODEOWNERS`, and `.github/FUNDING.yml` (commented placeholders) form the public repository surface.
- **Truthfulness.** Feature and verification claims in the README and site mirror `docs/RELEASE.md`, `docs/KNOWN-ISSUES.md`, and `CHANGELOG.md`: Linux application checks VERIFIED (936/936 twice), Windows verified, macOS deferred, CPU generation outcomes recorded, GPU reference quality UNVERIFIED, installer unsigned, model weights not bundled.

**Consequences.**

- Docs, README, and site share one vocabulary (name, tagline "Your models. Your keys. Your machine.", version `v0.1.0-alpha`, license Apache-2.0) and one attribution string.
- Repository owner (`Vecesta-co`), contact email (`vansh@vecesta.co`), and release links must stay aligned with the published repository at `https://github.com/Vecesta-co/MinKai` and the live site at `https://vecesta-co.github.io/MinKai/`.
- Screenshot capture remains reproducible via the local ignored script without adding a runtime dependency or CI job.

## ADR-017 - Desktop shell lifecycle and master-key persistence

- **Date:** 2026-12-16
- **Status:** Accepted (Windows verified; macOS/Linux UNVERIFIED)

**Context.** Step 8b turns the ADR-016 Tauri 2 + Node sidecar spike into a production desktop build. ADR-016 closed the four spike gaps (single-process static serving, process cleanup, port-0 handshake, real CSP); this ADR records how the shell is wired, how the sidecar is torn down, and how the vault master key survives launches. Provider id `comfyui` and the web API are unchanged.

**Decision.**

- **Shell and capabilities.** `apps/desktop` is a Tauri 2 Rust binary with `productName: MinKai`, identifier `com.minkai.desktop`, version read from the root `package.json`, original generated icons, and no web code. Its only embedded asset is a local loading placeholder. The single capability `capabilities/default.json` grants only `core:default` to window `main`; the shell exposes no IPC commands. The embedded placeholder uses `default-src 'none'; style-src 'unsafe-inline'`; production Studio is served by Fastify with its own CSP (ADR-016, Phase B).
- **Sidecar spawn.** On start the shell resolves the staged runtime (`<resources>/app` in release, `src-tauri/resources/app` or `MINKAI_DESKTOP_APP_DIR` in debug), loads or creates the master key, and spawns `<app>/node.exe apps/server/dist/main.js` with `HOST=127.0.0.1`, `PORT=0`, `SERVE_WEB=1`, `WEB_ORIGIN=auto`, `DATA_DIR=<Tauri app data dir>`, and `MINKAI_MASTER_KEY=<key>`. It reads stdout until the single `MINKAI_READY {"host":"127.0.0.1","port":<n>}` line, with a 30 s deadline and a bounded stderr tail; stderr is never logged with the key. On success the window navigates to `http://127.0.0.1:<n>/` and is shown; on timeout/exit/validation failure it shows a visible self-contained `data:` error page with the reason. `WEB_ORIGIN=auto` was added so CORS grants no cross-origin access and `/api/bootstrap` pins Origin to the validated request Host (with port), since the port is unknown when the environment is created.
- **Master-key persistence.** The first run generates 32 random bytes via the OS CSPRNG (`getrandom`), encodes them as 64 lowercase hex characters, and creates `<DATA_DIR>/master.key` exclusively (`create_new`), with mode `0600` on Unix or a protected DACL containing a single full-access ACE for the current user on Windows (`SetNamedSecurityInfoW`). Later launches read and validate the same file and reuse it, so encrypted provider keys stay decryptable; the key is never logged, passed on any command line, or written outside the data directory. A malformed existing key is a hard startup error — silently regenerating would make stored keys unreadable. Deleting the file likewise loses stored provider keys.
- **Process cleanup and single instance.** Windows attaches the sidecar immediately after spawn to a Job Object configured with `JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE` (plus `CREATE_NO_WINDOW`), so closing the shell normally or crashing it closes the last handle and kills the sidecar tree. On Unix the child gets a new session/process group (`setsid`) and shutdown sends `SIGKILL` to `-pid`; Linux also sets `PR_SET_PDEATHSIG` from a thread kept alive for the process lifetime. `RunEvent::Exit` and `Sidecar::drop` both call the same kill path. `tauri-plugin-single-instance` is registered first; a second launch exits and focuses/unminimizes the existing window rather than spawning another server.
- **Packaging.** `pnpm desktop:prepare` builds workspace libraries, server, and web, deploys the server with `pnpm --filter @minkai/server deploy --prod --node-linker=hoisted`, strips sources/tests from bundled workspace packages, copies the current Node runtime and staged app, and leaves it at `apps/desktop/src-tauri/resources/app` (gitignored). `pnpm desktop:build` runs the same preparation then `tauri build --bundles nsis` on Windows (NSIS only; MSI/WiX is not used). The installer bundles Node, `node_modules`, server dist/migrations/prompts, and web dist; it bundles no `data/`, keys, or model weights. The Tauri CLI is a local devDependency; no global install or desktop CI job is added (BACKLOG).

**Measured outcome (Windows 11 Pro build 26300, x64, 2026-12-16).** NSIS installer `MinKai_0.0.0_x64-setup.exe` is 39.01 MiB (40,905,816 bytes); installed footprint is 167.93 MiB (100.44 MiB bundled `node.exe`, 57.67 MiB production `node_modules`, remainder app/web/server). Installed-app smoke evidence (`reports/step-8b-artifacts/smoke-evidence.json`, gitignored) across repeated clean runs:

- Cold first run: loopback navigation visible to CDP in 1.14–2.91 s; Studio reload under CSP showed in 1.22–4.03 s. Warm launch reached visible Studio in 1.62–2.32 s (in-page render 0.61–1.20 s after navigation; final recorded run 1.62 s / 0.61 s).
- Studio loaded under the production CSP with zero CSP violations/page errors, mock generation reached Done, and Open in Canvas showed the Node Prompt editor.
- Listener was only `127.0.0.1:<ephemeral>`; loopback `/api/health` returned 200; the LAN address probe was unreachable; `Host: evil.example` and cross-origin `/api/bootstrap` both returned 403.
- `master.key` appeared only in `%APPDATA%\com.minkai.desktop\master.key` (65-byte file, 64 hex chars + newline); `icacls` showed a single full-access ACE for the current user; SHA-256 of the key string was identical across cold and warm launches. The key bytes are not recorded in evidence.
- Second launch exited with code 0 in under 8 s while process counts stayed at one shell and one bundled Node; graceful window close removed both processes and freed/refused the port in 0.87–0.92 s; hard-killing the shell (`SIGKILL`/TerminateProcess) removed the sidecar via the Job Object in 1.24–1.41 s.

**Consequences.**

- Windows x64 is the only desktop target built and smoke-tested. macOS/Linux shell code paths (process groups, `PR_SET_PDEATHSIG`, 0600 permissions, non-NSIS bundles) are written but **UNVERIFIED**.
- The bundled Node runtime and `node_modules` dominate installer/installed size compared with the spike's measured footprint; this trades size for zero system Node dependency.
- Installers are unsigned; code signing, macOS notarization, auto-update, and a CI desktop build are deferred to the BACKLOG.
- The production CSP uses `script-src 'self'` with no `'unsafe-eval'`: the web client's pre-module `public/zod-config.js` sets Zod's global config to `jitless: true`, disabling its `Function` probe and JIT compiler; `'unsafe-inline'` remains only in `style-src`, and theme bootstrap is an external module.

## ADR-016 - Desktop packaging: Tauri 2 + Node sidecar (with Electron fallback)

- **Date:** 2026-12-13
- **Status:** Accepted

Step 8b (this phase) closes the four gaps the spike identified: static serving moves into the Fastify server (one Node process), process cleanup uses a Job Object / process-group kill instead of `taskkill /T /F`, the server binds port 0 and reports the chosen port via a `MINKAI_READY` handshake line, and a restrictive CSP replaces the spike's `null` CSP.

**Step 8b outcome (2026-12-16).** Shipped as `apps/desktop`; see ADR-017 for the shell, sidecar lifecycle, `master.key` persistence, and production measurements (39.01 MiB NSIS installer, 167.93 MiB installed, 1.62–2.32 s warm launch to Studio; Windows verified, macOS/Linux UNVERIFIED). The spike numbers below remain the spike baseline.

Measured on Windows 11 Pro (build 26300, x64):

- Install size: 27.63 MiB NSIS installer; 112.11 MiB installed (10.64 MiB app + 100.44 MiB bundled `node.exe` + 1.02 MiB web).
- Startup: 6.3 s first run to window built; 1.67–3.46 s warm start.

**Context.** Step 8 must choose a desktop packaging path without shipping production installers yet. MinKai is a local-first TypeScript monorepo: `apps/server` is a Fastify API and `apps/web` is the Studio SPA. A desktop build must launch `node apps/server/dist/main.js` with `HOST=127.0.0.1`, bind a retry-safe loopback port, load Studio, complete a mock-provider generation, terminate the server when the window closes, and keep the API unreachable from the LAN. No Tauri dependency may enter `package.json` until this ADR is accepted.

The spike ran on Windows 11 Pro (build 26300, x64) because that was the available machine; macOS and Linux were not exercised. It lived in a git-ignored `scratch/tauri-spike` directory and was never committed. The shell used Tauri CLI/crate 2.13.1, `tauri-plugin-shell` 2.6.0, and wry 0.58.2. `apps/server` currently has no static-file serving, so the spike used a throwaway Node wrapper that served `apps/web/dist` and proxied `/api` to Fastify. That wrapper is evidence scaffolding, not the proposed production shape.

**Decision.** Propose Tauri 2 plus a Node sidecar as the default desktop path, subject to PM acceptance and the Step 8b gates below. The Tauri shell owns only process and window lifecycle: allocate loopback ports, spawn one Node process for the server, wait for `/api/health`, open the webview at the chosen loopback origin, and terminate the process tree on close. The server keeps `HOST=127.0.0.1`, an exact `WEB_ORIGIN`, the Host allow-list, the session token, and same-origin bootstrap; the webview receives no Tauri IPC permissions beyond `core:default`.

Step 8b should remove the spike wrapper by teaching `apps/server` to serve `apps/web/dist` itself, so the installed app runs one Node process, not a wrapper plus Fastify. Electron remains a first-class fallback: if Step 8b fails a gate on cross-platform WebView behavior, process cleanup, CI cost, or signing, switch to Electron with Fastify hosted in the main or a utility process. No Tauri package is added to the repository by this ADR.

**Alternatives considered.**

- **Tauri 2 + Node sidecar (proposed).** Smallest installer, keeps the existing TypeScript server unchanged, and uses the OS webview.
- **Electron 45 with Fastify in the main/utility process (fallback).** Bundled Chromium and Node, consistent rendering, one toolchain, but a much larger install.
- **Launcher-only (browser plus tray/CLI).** Simplest to ship but not a one-click desktop product; rejected for this milestone.
- **Tauri with the server rewritten in Rust.** Would remove the Node runtime but duplicates the Fastify/job/provider stack; rejected as a rewrite, not packaging.
- **Neutralino, Wails, or other shells.** Not evaluated; outside the Step 8 spike.

**Evidence.**

| Dimension          | Tauri 2 + Node sidecar (Windows measurement)                                                                                                                                                                                                                        | Electron 45 (runtime measurement / estimate)                                                                                                                                                | Notes                                                                                                                                                                                |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Install size       | 27.63 MiB NSIS installer; 112.11 MiB installed (10.64 MiB app + 100.44 MiB bundled `node.exe` + 1.02 MiB web). WebView2 is a shared OS runtime and is not counted.                                                                                                  | 151.17 MiB official `win32-x64` zip; 357.58 MiB unpacked runtime plus ~1 MiB app. Installer was not built; estimate ~150 MiB.                                                               | Tauri is ~3.2x smaller installed and ~5.5x smaller to download. The 100.44 MiB Node sidecar, not Tauri, sets the floor. Tauri's "as small as 600 KB" claim describes an empty shell. |
| Startup            | Measured to window built: 6.3 s first run, 1.67-3.46 s warm. Server ready 2.08 s after sidecar spawn; first API call 0.84 s after the window was built.                                                                                                             | Not measured. Unknown; do not compare until a packaged Electron build is timed on the same machine.                                                                                         | Windows Defender and disk cache make first-run numbers noisy; repeat warm launches are the useful comparison.                                                                        |
| Cross-platform     | Windows WebView2 only tested. Tauri supports macOS WKWebView and Linux WebKitGTK, but both need platform dependencies and rendering-parity tests.                                                                                                                   | Bundles Chromium and Node on Windows, macOS, and Linux. Not packaged or tested here. Rendering is consistent by construction.                                                               | WebView2 ships with Windows 10 1803+/11; Linux needs WebKitGTK packages. Electron removes WebView variance but is larger.                                                            |
| Sidecar complexity | `externalBin` requires target-triple-suffixed binaries; the shell plugin spawns them; readiness needs a poll. On Windows a parent-only kill orphans the Fastify grandchild, so the spike used `taskkill /T /F`. Production needs a Job Object or one process.       | Node is built in; Fastify can run in the main or a utility process, so there is no second runtime or wrapper. Port, readiness, and cleanup still exist, but there are fewer moving parts.   | The spike wrapper existed only because the server cannot serve the SPA. Step 8b should add static serving rather than ship a proxy.                                                  |
| Security           | Capabilities/permissions restrict IPC; the loopback page used no Tauri IPC. CSP was `null` in the spike and is not acceptable. Host allow-list, session token, and same-origin bootstrap stayed intact; listeners were `127.0.0.1` only and the LAN IP was refused. | Use `nodeIntegration: false`, `contextIsolation: true`, and `sandbox: true`; no preload if the page only calls HTTP. Main-process Node is fully privileged. The same server controls apply. | Both need a restrictive CSP, no remote content, and the existing loopback checks. Tauri's IPC model is mostly unused when the page is a remote loopback URL.                         |
| Build/CI           | Rust 1.100.1 + MSVC 14.44 + Windows SDK 10.0.26100; release build took 3m12s here. CI needs Rust and native dependencies on three OSes, plus caching.                                                                                                               | Node 24+ only, matching the repo; electron-builder or Forge; simpler CI, no Rust. Signing is still platform-specific.                                                                       | Tauri adds a second toolchain and language to a TypeScript-only repo. The Rust shell was small, but the toolchain is not.                                                            |
| Updates            | Official updater uses signed bundles and a static JSON endpoint; full-bundle updates by default; key management is required. Not implemented.                                                                                                                       | `autoUpdater`/Squirrel.Windows and macOS; electron-updater; signed artifacts required; Linux support depends on packaging. Not implemented.                                                 | Neither path was exercised. Both need code signing and notarization before a real release.                                                                                           |
| 2-year maintenance | Tauri 2 is stable; WebView2 is evergreen on Windows, WKWebView follows macOS, and WebKitGTK varies by distro. Plugin and Rust churn is small but real; Linux packaging is fragmented.                                                                               | Eight-week major cadence (45.7.0 on 2026-12-09), frequent Chromium security upgrades, large ecosystem, native/N-API checks; larger binary.                                                  | For a TypeScript-only team, Electron is lower language risk; Tauri is lower runtime size but adds Rust plus a WebView matrix.                                                        |
| Local-first fit    | Strong: small download, local data, OS webview. Rendering parity on macOS and Linux is unproven.                                                                                                                                                                    | Strong: local data, consistent Chromium rendering, easy canvas parity, at roughly three times the installed size.                                                                           | MinKai downloads multi-GB models anyway, so 100-250 MiB matters less than rendering and maintenance; the installer is still about five times smaller with Tauri.                     |

**Spike evidence.**

- The release app launched `node apps/server/dist/main.js` with `HOST=127.0.0.1`, a per-run `PORT`, a scratch `DATA_DIR`, and `WEB_ORIGIN` equal to the webview origin.
- Studio loaded in the real WebView2 window. Playwright over CDP confirmed the title `MinKai`, model `sd-1.5`, a real prompt, and a succeeded job with `providerId: mock-local` that produced one 512x512 asset.
- `Get-NetTCPConnection` showed listeners only on `127.0.0.1`; connecting to the machine's LAN address on the same port was actively refused.
- After the close path was fixed to exit explicitly, a clean run removed the app, wrapper, and Fastify processes and left no listeners; the process tree was gone about 6 seconds after `taskkill /PID <app>`. A parent-only kill had previously left Fastify running, which is why the spike uses `taskkill /T /F`.
- The Electron floor was measured from `electron@45.7.0`: 357.58 MiB unpacked `win32-x64` runtime, with `electron.exe` alone at 239.2 MiB. The official `electron-v45.7.0-win32-x64.zip` is 151.17 MiB.

**Consequences.**

- This ADR is Proposed, not Accepted. No Tauri dependency, script, workflow, or production packaging change is committed by Step 8.
- The positive result is Windows-only. macOS WKWebView, Linux WebKitGTK, signing, notarization, and auto-update remain unproven.
- Tauri's headline size claim is misleading for MinKai: the Node sidecar is 100.44 MiB, so the realistic installed saving over Electron is about 3x, not orders of magnitude.
- The spike's `taskkill /T /F` cleanup is not production quality. A Job Object with kill-on-close, or a single-process sidecar, is required.
- The server must serve the built SPA before packaging. Shipping the spike wrapper would add a second process, another port, and a proxy hop.
- `PORT=0` is currently rejected and the spike pre-bound and released an ephemeral port, leaving a small race. Step 8b should either let the server bind port `0` and report the chosen port or add retry-safe allocation.
- CSP was disabled in the spike. A production shell needs a restrictive CSP, no remote debugging, minimal capabilities, and no Tauri IPC surface unless the webview actually uses it.
- Electron remains a viable fallback because it avoids Rust and the WebView matrix, at the cost of a roughly 3x larger install.

**Follow-up (Step 8b, only after PM accepts this ADR).**

1. Add static serving for `apps/web/dist` inside `apps/server`, including SPA fallback and cache headers, so one Node process serves Studio and `/api`.
2. Spawn that single process from the Tauri shell; keep `HOST=127.0.0.1`, exact `WEB_ORIGIN`, and the existing Host/token/bootstrap checks.
3. Replace `taskkill` with a Windows Job Object (kill-on-close) and a POSIX process group; verify no orphan after window close, crash, and forced exit.
4. Remove the ephemeral-port bind/release race by allowing the server to bind port `0` and report the actual port, or by retrying on `EADDRINUSE`.
5. Set a restrictive CSP, disable remote debugging, and keep capabilities at `core:default` with no IPC unless required.
6. Build and test macOS and Linux packages, including Canvas/WebGL parity, before declaring cross-platform support.
7. Define signing, notarization, and update-channel requirements; do not enable auto-update in Step 8.
8. If any gate fails or the Rust/WebView maintenance cost is unacceptable, switch to the Electron fallback and keep the server API unchanged.

**Sources.** Tauri sidecar: <https://v2.tauri.app/develop/sidecar/>. Tauri security: <https://v2.tauri.app/security/>. Tauri Windows installer/WebView2: <https://v2.tauri.app/distribute/windows-installer/>. Tauri updater: <https://v2.tauri.app/plugin/updater/>. Tauri prerequisites: <https://v2.tauri.app/start/prerequisites/>. Tauri size claim: <https://v2.tauri.app/>. Electron process model: <https://www.electronjs.org/docs/latest/tutorial/process-model>. Electron security: <https://www.electronjs.org/docs/latest/tutorial/security>. Electron updates: <https://www.electronjs.org/docs/latest/tutorial/updates>. Electron 45.7.0 release assets: <https://github.com/electron/electron/releases/tag/v45.7.0>.

## ADR-014 - Apps and presets: data-only portable files, preview-first import, one execution engine, data-driven cinema phrasing

- **Date:** 2026-11-28
- **Status:** Accepted

**Context.** Phase 8 must turn a workflow into a simple form, share Apps safely, reuse Studio settings as presets, and make cinematic prompting approachable without hiding what a file will execute. App files must be portable, non-executable, size-limited, and identical after a clean install; all execution must retain the job engine's queue, cancellation, errors, and Assets.

**Decision.**

- **One graph and one runner.** An App is a strict version-1 definition containing a version-2 Canvas graph and at most 20 exposed fields. Fields address dot-separated `node.data` paths and carry type, label, default, constraints, options, and help. The server validates values, applies them to a clone, compiles the graph, and invokes the existing `CanvasRunner`; there is no App-specific execution engine.
- **Portable data only.** `.minkai-app.json` has a 512 KiB cap and passes shared safe-JSON parsing plus strict Zod validation in both browser and server. Malformed JSON, executable-looking text, prototype-related keys, non-plain/circular values, non-finite numbers, invalid defaults, and unknown versions fail closed. Local-reference Studio setups cannot be published because files do not bundle referenced asset bytes.
- **Preview before write.** `/api/apps/import/preview` validates and compiles without persistence, returning exact metadata, generated fields/defaults, execution waves, graph counts, and generation model/provider/capabilities. The UI requires an explicit Add App confirmation before `/api/apps/import`.
- **Presets are versioned data.** A preset stores effective prompt, model, params, tags, favorite, timestamps, and an optional validated 32-bit seed. Browser and server share the same serializer/parser and 512 KiB safety boundary.
- **Cinema phrasing is data.** Structured controls compile through Zod-validated JSON rule files per model family (SD 1.5, SDXL, Flux, Wan, generic), with stable ordering, an 8,000-character output cap, and per-family snapshots. Tuning wording does not require code changes.
- **Library is a read model.** Apps, presets, projects, assets, and recent jobs load through existing APIs; one query filters all four content sections. Project graph mutation lives in the Canvas editor; Library project open/duplicate/export/delete shipped in Phase 7.

**Consequences.**

- App export/import equivalence is covered by shared round-trip tests, fresh-server API tests, web tests, and a real-browser imported-App run.
- No new dependency or external API is introduced; built-in prompts, names, and UI copy are original.
- Malformed imports produce field-specific messages and never reach persistence or crash the UI.
- Phase 7 editor/project/bridge/performance work remains explicitly incomplete; Phase 8 does not claim the Canvas editor has shipped.

## ADR-013 — Local ComfyUI bridge and LLM helper: HTTP/WS-only client, JSON templates + strict injection, preflight, fake-server tests

- **Date:** 2026-11-15
- **Status:** Accepted

**Context.** Phase 6 must run workflows on the user's own ComfyUI (GPL-3.0, Python) with clear guidance when something is missing, plus an LLM prompt enhancer for any OpenAI-compatible endpoint. ADR-002 forbids bundling/copying/linking ComfyUI code. There is no real GPU in CI, so the bridge must be fully testable without one, and every claim about real generation must be honest about what was actually exercised.

**Decision.**

- **Transport only.** `packages/providers/src/comfyui/` is a thin typed client (`ComfyClient` over Node `fetch`, `ComfySocket` over `ws`) plus `discover`, `preflight`, `outputs`, `tracker`, and Zod `schemas`. Every response is validated; schemas are non-strict so additive server changes do not break parsing. Unknown WebSocket event types and malformed frames are ignored and never change job state. The only third-party imports are `ws` and `zod`. A workspace-scanning test (`no-comfyui-code.test.ts`) fails CI on any Python file, ComfyUI module import, or ComfyUI dependency.
- **Templates + injection.** `packages/workflows` stores ComfyUI API-format JSON templates, each paired with a params map (node id, input name, type, constraints). The injection engine validates strictly — an unknown node or field is a hard error — randomizes seeds, and uploads reference images through `/upload/image`. Four starters (SD 1.5 t2i/i2i, Wan 2.2 t2v/i2v) use widely available core nodes and declare VRAM/RAM requirements for the Phase 3 fit engine. They are marked `unverified` until the real-GPU pass in `docs/TESTING-LOCAL.md`.
- **Preflight, never download.** Before queueing, preflight resolves a template's required nodes and model files against `/object_info` and reports exactly which are missing and where to put them, with official download-page links. MinKai never downloads weights and bundles none.
- **Execution.** Submit `/prompt`, follow `progress`/`executing`/`executed`/`execution_*` over the WebSocket, fetch outputs via `/history` + `/view`, and map them to Assets. Cancel uses `/interrupt` (running) and `/queue` delete (queued); the socket reconnects. The job engine caches one provider instance per id and rebuilds it when key/settings change, disposing the old socket.
- **LLM helper.** Provider kind `llm` (`OpenAICompatibleProvider`) targets any OpenAI-compatible `/chat/completions` + `/models` endpoint (Ollama, LM Studio, vLLM, hosted). Enhancement is a synchronous chat call, so `submit`/`poll`/`cancel` are unsupported by design. System prompts are editable files (`apps/server/prompts/enhance-{image,video}.md`). Studio's "Enhance prompt" shows a before/after view and only overwrites the prompt on accept.
- **Settings vs secrets.** Per-provider connection settings (`baseUrl`, `model`, `authHeaderName`) live in a settings store; secret values (API key, ComfyUI auth header value) stay write-only in the vault. Every user-supplied base URL passes the SSRF guard; clients set `redirect: 'error'`.
- **Fake server.** `@minkai/fake-comfyui` replays recorded HTTP/WebSocket sequences (configurable models, missing nodes, latency, auth, failures). The full run, disconnect/reconnect, cancel, preflight, and LLM tests run against it and mocked HTTP.

**Consequences.**

- No GPL code enters the repo; the coupling is provably HTTP/WebSocket only.
- All ComfyUI runtime behavior is proven **only against the fake server**, not real hardware. The Phase Report and REFERENCES.md state this explicitly; templates stay `unverified` until `docs/TESTING-LOCAL.md` is completed on a real GPU.
- VRAM/RAM numbers are MinKai estimates (the Wan 2.2 5B "fits on 8 GB" figure is from the ComfyUI docs; RAM/recommended VRAM are ours), labeled as estimates and refined later (BACKLOG).
- DNS-rebinding pinning at connection time is parked; the SSRF guard validates resolved addresses at configuration time and clients refuse redirects.
- Files stay under 300 lines by splitting the client, socket, discovery, preflight, outputs, tracker, and schemas.

## ADR-012 — Studio and first-run: schema-driven params, deferred-delete undo, ≤3-click demo, plain-language error UX

- **Date:** 2026-11-13
- **Status:** Accepted

**Context.** Phase 5 needs a real creation surface (Studio) and a first-run flow that reaches a first generation in three clicks or fewer, with every provider failure rendered as a human message plus an action — never a raw stack. The UI kit has no Dialog/Slider/Select/Tabs primitives, the theme has no `--warning` token, and destructive gallery actions must be reversible without re-uploading bytes.

**Decision.**

- **Studio** (`apps/web/src/pages/studio.tsx` + `components/studio/`, `lib/use-studio*.ts`) has Image/Video modes, a prompt dock, a model picker, and a param form generated from each catalog model's Zod/JSON-schema params (`param-schema.ts` strips managed keys; `controls.tsx` provides Field/TextArea/Select/Segmented/Stepper/Slider). Aspect/duration/seed/batch, reference drag-drop, a credit/cost hint, and hardware-fit badges sit alongside live progress cards fed by SSE. Ctrl/Cmd+Enter submits. Settings persist to `localStorage` (`minkai.studio.v1`).
- **Gallery + history** (`gallery.tsx`, `lightbox.tsx`, `use-studio-history.ts`): search/favorites/sort, two-up compare, a keyboard-navigable lightbox, favorite/download/reuse/delete. Delete is **deferred**: the asset hides immediately and the server delete commits only after a 5 s undo window; Undo clears the timer and restores the row with no re-upload. A refresh inside the window filters pending deletes so they cannot resurrect, and compare selections prune when an asset disappears. Favorite is optimistic with rollback on failure.
- **First-run wizard** (`components/onboarding/`, `lib/onboarding.ts`, `lib/use-demo-generation.ts`): an auto hardware scan (no click) → "Try a demo" (click 1) → "Generate" (click 2, a real Mock job) → "Open Studio" (click 3). Hosted/local paths route to Providers/System and finish; Skip/Escape dismiss. The flag persists (`minkai:onboarding:v1`) and Settings can replay the tour. The demo uses the zero-key `mock-local` provider through the real engine, so the result also lands in the Studio gallery.
- **Error UX** (`lib/provider-error.ts`): one `describeError(code, detail)` mapper turns the typed taxonomy (and server `VALIDATION_ERROR`) into `{title, message, action, actionLabel, detail}` — fix-key / retry / switch-model / none. Detail is reduced to the first non-empty line and bounded to 240 chars, so no stack or credential echo reaches the UI. Progress cards and the wizard demo share it.

**Consequences.**

- The ≤3-click gate is proven by a component test (`onboarding.test.tsx`) and in the browser; the demo needs no keys, GPU, or network.
- Files stay under 300 lines by splitting hooks (`use-studio`, `use-studio-models`, `use-studio-history`, `use-demo-generation`) from presentational components.
- Warnings use the existing `accent` tokens (`border-accent/40 bg-accent/10`, `text-accent-foreground`) rather than inventing a `--warning` token, so the contrast gate is untouched.
- The local ComfyUI path only routes to System setup; the ComfyUI client itself is still parked (ADR-002, BACKLOG). Hosted adapters are contract-tested, not live-verified (ADR-011).

## ADR-011 — Hosted providers: independent REST adapters over a shared HTTP taxonomy, contract-tested with undici MockAgent, opt-in live suite

- **Date:** 2026-11-13
- **Status:** Accepted

**Context.** Phase 5 adds Higgsfield, fal.ai, and Replicate adapters. Rule 4 forbids inventing endpoints; rule 6 allows only MIT/Apache-2.0/BSD/ISC dependencies; the Phase 5 spec forbids real network in CI and requires an opt-in live suite. The official `higgsfield-js` SDK has no LICENSE, so it cannot be bundled or copied.

**Decision.**

- Each adapter is our own REST implementation extending a shared `HostedProvider` base (`packages/providers/src/hosted/`): credential guard, auth header, timeouts, and turning result URLs into stored bytes. No provider SDK is bundled — `higgsfield-js` was read for reference only (no license, no code copied); fal.ai and Replicate are called over REST directly.
- One HTTP module (`http.ts`) maps transport failures to the typed taxonomy in a single place: 401/403→auth, 429→rate-limit, 400/404/422→invalid-input, other→provider-down; an aborted-by-timeout controller→timeout, an external abort→canceled; malformed/schema-invalid bodies→provider-down. Every adapter therefore retries and cancels identically.
- A shared contract suite (`test/contract-suite.ts`) runs every adapter against **undici `MockAgent`** with `disableNetConnect()`, covering success (submit→poll→download real bytes), 401, 429, malformed JSON, timeout, and cancel. undici (MIT, dev-only) replaces the same global dispatcher Node's `fetch` reads, so no unmocked request can escape.
- Live verification is opt-in (`test/live/hosted.live.ts`, `pnpm test:live`): each suite `describe.skipIf` unless its key (`FAL_KEY` / `REPLICATE_API_TOKEN` / `HIGGSFIELD_API_KEY`) is present; never in CI.
- The registry surfaces a `verification` field per provider — `mock` (Demo), `contract` (Contract-tested), `live` (Live) — rendered as a badge whose title states "not yet run against the live API" for contract providers.

**Consequences.**

- Replicate and fal.ai contracts were re-verified against their official docs on 2026-11-13 and match the adapters verbatim (REFERENCES.md, Phase 5).
- Higgsfield is **partially verified**: auth header, `/requests/{id}/status` polling, `status_url`/`cancel_url`, and `completed` status are confirmed against the SDK README; submit paths were corrected to the SDK's `/v1/text2image/soul` and `/v1/image2video/dop`. The request-body schema and signed reference-upload flow remain UNVERIFIED and are flagged in REFERENCES.md and the Phase Report; the adapter is contract-tested only.
- Adding a hosted provider = one subclass + one contract spec + one registry definition; the error mapping, retry, cancel, and verification badge come for free.

## ADR-010 — Job engine: SQLite queue, per-provider concurrency, retryable-only backoff, crash recovery, SSE; content-addressed asset store

- **Date:** 2026-11-12
- **Status:** Accepted

**Context.** Phase 4 needs a reliable job engine over the provider interface with zero real network calls. Jobs must survive a crash, respect per-provider concurrency, retry only retryable errors with backoff, be cancelable, stream progress, and persist generated assets with dedupe and thumbnails. Everything must be testable (dependency injection, fake timers) and safe (path-traversal guard, size limits) per rules 3, 5, and 8.

**Decision.**

- The SQLite `jobs` table is the single source of truth. `JobEngine` is a polling loop (`tickMs` 200 ms default, injectable `now` clock) guarded by a `ticking` flag so ticks never overlap. States: queued / running / succeeded / failed / canceled.
- Per-provider concurrency is a data map (`DEFAULT_CONCURRENCY`: mock-hosted 2, mock-local 1, mock-llm 4; unknown providers default 1). `startQueued` counts running jobs per provider and launches FIFO by `createdAt` only up to the limit; `nextRunAt` gates backoff retries so they are not eligible early.
- Providers are stateful (the mock keeps jobs in memory; real adapters will hold HTTP/WS clients), so the engine caches one instance per `providerId` keyed by its API key and rebuilds it only when credentials change (`providerFor`).
- Retry is retryable-only: `error.retryable && attempts < maxAttempts` (default 3) re-queues with exponential backoff `baseMs * 2^(attempts-1)` capped at `backoffCapMs` (defaults 500 ms base, 30 s cap); non-retryable or exhausted attempts → failed (`handleFailure`, `backoff.ts`).
- Cancel: a queued or running job becomes canceled; a running job with a `providerJobId` calls `provider.cancel` first, best-effort (its error is swallowed so cancel always completes).
- Crash recovery on boot (`recover` → `recoverRunning`): any job left `running` by a previous process is re-queued with `providerJobId` cleared and progress reset, then broadcast — never silently lost. It is idempotent (only `running` rows are touched) and re-submits fresh, so a restart never duplicates a finished job.
- Every state change goes through `setJob`, which persists then broadcasts the full `Job` over SSE (`event: job`) at `/api/events`. Create, launch, progress, succeed, fail, cancel, and recover all broadcast.
- Asset store is content-addressed on disk: `data/assets/<hash[:2]>/<sha256>.<ext>`. Identical bytes share one file and one thumbnail, but each save gets its own DB row so job linkage is preserved. Size limit 50 MB (413), empty data rejected (400). Image thumbnails use `sharp` → 256 px WebP q80. Every path is resolved through `resolveSafe` (root = `data/assets`) so no input- or DB-derived path can escape.
- Dependency injection throughout: `db`, `registry`, `vault`, `assets`, `sse`, `concurrency`, `maxAttempts`, backoff params, `tickMs`, and `now` are all injectable, enabling fake-timer unit tests and an in-process crash-recovery test.

**Consequences.**

- Zero real network in Phase 4: only `MockProvider` runs. The same engine drives Demo mode — `mock-local` requires no key and serves the catalog's text-to-image models, so a full generation flows through the real UI path with zero keys.
- Crash recovery is proven two ways: an in-process `recover` test and a real kill-mid-job + restart against a file DB (P4.8 gate).
- Windows libsql holds file handles until process exit (ADR-004), so in-process tests use a `:memory:` DB but a real temp asset dir (`assetDir` DI) — `':memory:'` is not a valid filesystem path on Windows.
- `sharp` is server-only (Apache-2.0, libvips prebuilds); thumbnails are best-effort per image. Asset retention/GC, video thumbnails, per-provider concurrency config UI, and SSE replay beyond the ring buffer are parked in BACKLOG.md.
- SSE broadcasts every state change with a monotonic id. `SseManager` keeps the last 100 events and, when a browser reconnects with `Last-Event-ID`, replays the events newer than that id before adding the client, so a short disconnect resumes without a REST round-trip. A gap larger than the buffer, or a server restart, still falls back to a REST re-fetch. The web `useJobEvents` hook ignores malformed payloads and lets the next event replace them; the Canvas reducer treats replayed duplicates as no-ops.

## ADR-009 — Key vault: AES-256-GCM envelopes, env/file master key, write-only masked keys, rotate command

- **Date:** 2026-11-12
- **Status:** Accepted

**Context.** Phase 4 stores user provider keys locally. Rule 5 forbids secrets in git, logs, or API responses: keys are write-only and the UI only sees masked values. We need encryption at rest, a master key that works on a clean machine with zero configuration, owner-only file permissions best-effort on Windows, and a way to rotate the master key without losing keys.

**Decision.**

- AES-256-GCM via `node:crypto` (no dependency). Each secret is a JSON envelope `{ v: 1, iv, tag, data }` (base64 fields) with a fresh 12-byte random IV per encryption. The GCM tag authenticates the ciphertext, so tampering or a wrong master key fails closed (`decrypt-failed`); a malformed envelope fails as `bad-envelope`. Zod validates the envelope shape on read.
- Master-key resolution (`resolveMasterKey`): `MINKAI_MASTER_KEY` env (64 hex chars = 32 bytes) wins; else a `:memory:` dataDir gets an ephemeral random key (tests); else read `data/master.key`, generating and writing it on first run. The source is tracked as `env` / `file` / `memory`.
- File permissions: `writeFileSync(..., { mode: 0o600 })` is enforced on POSIX. On Windows, chmod only toggles the read-only flag and the file inherits the user-profile ACLs — documented best effort, not a hard guarantee.
- Write-only: `KeyVault` is the only component that ever sees plaintext. `setKey` stores the envelope plus `last4`; every external surface (`getMasked`, `listMasked`, all API responses) returns only `{ providerId, last4, updatedAt }`. `getKey` (plaintext) exists for in-process adapter use only and is never serialized.
- Rotation: `vault.rotate(newKey)` decrypts **all** rows before writing any (a wrong old key fails fast with no partial update), then re-encrypts inside one DB transaction. The `vault:rotate` command (`pnpm --filter @minkai/server vault:rotate`) refuses when the env key is set or dataDir is `:memory:`, stages `master.key.new`, re-encrypts, then renames old → `master.key.bak` and new → `master.key`, keeping the backup until the user verifies startup.

**Consequences.**

- A key never appears in any API response, log line, or error — proven by a grep-style leak test (`apps/server/test/key-leak.test.ts`) plus vault unit tests (round-trip, tamper, wrong key, masking) and a rotate-CLI test.
- Zero-config local-first: the first run generates a master-key file; power users can pin it via env. The encryption itself is platform-independent.
- Windows owner-only permissions are best effort (documented in code and here).
- Rotation keeps a recoverable `.bak` the user must delete after verifying; env-based keys are rotated by replacing the env value, not by the command.

## ADR-008 — Hardware detection: vendor probes behind a DI interface, tiers as data, settings-backed override

- **Date:** 2026-11-12
- **Status:** Accepted

**Context.** Phase 3 must detect CPU/RAM/GPU/VRAM on the server (the browser cannot see the GPU) and survive every hostile environment: missing vendor tools, driver failures, garbage output, hung processes, iGPU+dGPU mixes, and Apple unified memory. Hard-coding tier thresholds or shell strings would be untestable and unsafe (rules 3 and 5).

**Decision.**

- One module per probe behind a common `Probe` interface (`apps/server/src/hardware/`): NVIDIA (`nvidia-smi` CSV), AMD (`rocm-smi` JSON, Linux only), Apple (`sysctl` + `system_profiler`, macOS only), and a generic `systeminformation` fallback. Every command/flag/output key was verified against official docs or primary source first (REFERENCES.md, Phase 3 section).
- All probes spawn through one `CommandRunner`: argument arrays, `shell: false`, 3 s timeout with SIGKILL, 1 MB output cap, and a structured result — no probe can throw or hang the server. Missing tools (ENOENT) are silent; other failures become profile warnings.
- Merge rule: a successful vendor probe replaces **all** generic readings for that vendor (multi-GPU lists stay intact); other vendors keep their generic readings; GPUs sort by VRAM descending so index 0 is primary.
- Tier thresholds are data (`TIER_RULES` in `tiers.ts`: workstation 24 GB VRAM/64 GB RAM, high 12/32, mid 8/16, entry 4/8; first match wins, else cpu-only), not branching logic.
- Apple Silicon reports total RAM as VRAM with `unifiedMemory: true` and an estimation warning; free VRAM is `null` (not measurable per-GPU).
- The profiler caches for 30 s with an injectable clock; `POST /api/system/refresh` bypasses the cache. The final profile is Zod-validated before it leaves the server.
- Manual override lives in the settings table (`hardware.override`: tier / total RAM / primary VRAM), applied before tiering, validated with Zod on write, and surfaced as a warning when active. `PUT {}` clears it.
- Live stats (`GET /api/system/live`) are SSE: per-client 2 s interval, timers tracked and cleared on disconnect, free VRAM from `nvidia-smi` (or `rocm-smi` on Linux), `null` when unavailable.

**Consequences.**

- Every probe is testable with golden fixtures and fake runners; the timeout test spawns a real sleep process and asserts it is killed. AMD ROCm, Apple M-series, and NVIDIA multi-GPU paths are fixture-only on this Windows dev machine.
- Adding a vendor = one new probe module + one merge entry; tier tuning = editing the data array.
- The fit engine (`packages/catalog`) is pure: requirement + profile → verdict/reason/suggestion, table-tested at every boundary. Catalog numbers are estimates, labeled as such in the UI.
- The override is a correction tool, not a second detection path: it can adjust tier/RAM/primary VRAM but never fabricates driver or per-GPU detail beyond a single manually configured GPU.

## ADR-007 — Theme system: CSS-as-data accents with light-dark() and color-scheme

- **Date:** 2026-11-12
- **Status:** Accepted

**Context.** Phase 2 requires six accent themes × light/dark/system modes, persisted with no flash on reload, and "adding a theme must require only one new file". Duplicating token sets per mode in JS or generating CSS from TS would create drift between what the contrast gate checks and what the app ships.

**Decision.** Tokens are CSS-as-data. `packages/ui/styles/base.css` defines neutral tokens as `light-dark(#light, #dark)` pairs and switches mode purely through `color-scheme` on `[data-mode='light'|'dark'|'system']` (system = `light dark`, so `prefers-color-scheme` applies with no JS). Each accent is one file in `packages/ui/themes/<id>.css` setting the ten required tokens on `[data-accent='<id>']`; `minkai-green.css` also matches `:where(:root)` as a zero-specificity fallback. The registry (`import.meta.glob`) both injects the stylesheets and parses the same raw text for validation, and the node contrast script reads the same files from disk — one source of truth, no codegen. A synchronous inline script in `index.html` applies the saved `{mode, accent}` from localStorage before first paint; it validates accent as a slug rather than a fixed list so new theme files need no script change. React (`ThemeProvider`) re-validates with Zod against the registry.

**Consequences.**

- Adding a theme = one new CSS file; registry, picker, palette, gallery, and contrast gate pick it up automatically.
- `pnpm contrast` (part of `pnpm check`, hence CI) fails below WCAG AA for any accent × mode: 4.5:1 text/buttons, 3:1 focus ring.
- The component gallery previews all combinations with wrapper divs carrying `data-mode`/`data-accent`; `light-dark()` resolves at the point of use, so nested previews work.
- Supersedes the token location in ADR-005: the neutral theme now lives in `packages/ui/styles/base.css`, and `apps/web/src/index.css` only imports it. Styling is tokens-only (no `dark:` utilities).

## ADR-006 — axe-core (MPL-2.0) as a dev-only test dependency

- **Date:** 2026-11-12
- **Status:** Accepted

**Context.** Phase 2 explicitly requires automated axe accessibility checks on the component gallery and shell. axe-core is MPL-2.0, outside the rule-6 allowlist (MIT/Apache-2.0/BSD/ISC).

**Decision.** Allow axe-core as a devDependency only. It is never imported by shipped application code, never bundled into the web build, and runs exclusively in Vitest. MPL-2.0 copyleft is file-level: it applies to modifications of axe-core's own files, not to separate MinKai source that merely calls it.

**Consequences.**

- The shipped app's dependency graph stays within the allowlist.
- If axe-core is ever needed at runtime, this exception must be revisited first.
- Recorded in REFERENCES.md with the license read from the installed LICENSE file.

## ADR-005 — shadcn base-nova setup: manual deps, documented theme, no bundled font

- **Date:** 2026-11-12
- **Status:** Accepted

**Context.** `shadcn init` (style base-nova, neutral base color) wrote `components.json` but its dependency-install step crashed on this Windows machine (the CLI spawned a broken npm-global pnpm path). Two facts verified from the installed packages and official docs: `shadcn/tailwind.css` ships only keyframes/custom variants — the color tokens come from the preset, which the CLI fetches remotely; and the offered font `@fontsource-variable/geist` is OFL-1.1, outside our license policy (rule 6).

**Decision.** Install the runtime deps manually with exact pins (`cn`, `tw-animate-css`, `@base-ui/react`; all MIT, LICENSE files read). Transcribe the default neutral theme (`:root`, `.dark`, `@theme inline` token map, radius scale) from the official shadcn theming docs into `apps/web/src/index.css`. Use the system font stack instead of Geist. `cn` replaces clsx + tailwind-merge (its documented purpose), so those two are not dependencies.

**Phase 9 amendment (2026-11-28).** The `shadcn` runtime CLI and its CSS utility import were removed after confirming that none of their custom variants/utilities are used. Components remain local source; adding future components requires an explicitly reviewed dev dependency rather than shipping the CLI to users.

**Consequences.**

- Theming is fully local and auditable; accent themes (Phase 2+) override the same tokens.
- Adding components later via `shadcn add` works against the existing `components.json`.
- No OFL-licensed asset enters the repo.

## ADR-004 — SQLite via embedded libsql (@libsql/client), not better-sqlite3

- **Date:** 2026-11-12
- **Status:** Accepted

**Context.** Phase 1 needs SQLite + Drizzle with zero-friction installs on Linux, macOS, and Windows. Verified facts (2026-11-12): drizzle-orm 0.45.4 has **no `node:sqlite` driver** (checked its package exports); better-sqlite3 13.1.1 ships per-ABI native prebuilds and its latest GitHub release lists no prebuild assets for Node 26 (ABI 147), risking a node-gyp source build on contributor machines.

**Decision.** Use `@libsql/client` 0.18.0 (MIT) in embedded file mode (`file:` URL) with `drizzle-orm/libsql` and its async migrator. libsql is a SQLite-compatible fork; its Node-API prebuilds are ABI-stable across Node 24/26 and all three CI platforms.

**Consequences.**

- No native compilation anywhere; `pnpm i` works on a clean machine.
- The DB client API is async (libsql), unlike better-sqlite3's sync API.
- Data stays a single local file under `data/` — local-first unchanged.
- **Windows caveat (verified 2026-11-12):** libsql 0.5.29 never finalizes prepared statements, so on Windows the DB file stays locked until process exit even after `client.close()` (proven by probe; GC releases it). Server tests therefore use `:memory:` (`openDb(':memory:')`, single connection by design); the file path is exercised by running the real server. POSIX platforms are unaffected (unlink works on open files).
- Revisit if Drizzle ships a first-party node:sqlite driver.

## ADR-003 — Toolchain pinning (Phase 1)

- **Date:** 2026-11-12
- **Status:** Accepted

**Context.** The monorepo needs a reproducible toolchain. All versions below were read from the npm registry on 2026-11-12 (latest stable), not from memory.

**Decision.** Pin exact versions in every package.json; `packageManager: pnpm@12.18.0`; engines `node >=24`; `.nvmrc` = 24 (active LTS).

| Package                         | Version | Note                                                              |
| ------------------------------- | ------- | ----------------------------------------------------------------- |
| typescript                      | 5.9.3   | **Not 7.0.2**: typescript-eslint 8.72.2 peers `typescript <6.1.0` |
| pnpm                            | 12.18.0 | packageManager field                                              |
| vitest                          | 5.1.2   | `test.projects`; V8 coverage thresholds per package               |
| eslint                          | 10.14.0 | flat config only                                                  |
| typescript-eslint               | 8.72.2  |                                                                   |
| prettier                        | 3.10.1  |                                                                   |
| eslint-config-prettier          | 10.1.8  |                                                                   |
| tsx                             | 4.23.15 | server dev runner                                                 |
| fastify                         | 5.12.8  |                                                                   |
| @fastify/cors                   | 11.4.1  |                                                                   |
| pino                            | 10.4.0  |                                                                   |
| pino-pretty                     | 13.2.0  | dev only                                                          |
| zod                             | 4.6.7   | v4 API (`z.url()`, `z.iso.datetime()`)                            |
| drizzle-orm                     | 0.45.4  | libsql driver (ADR-004)                                           |
| drizzle-kit                     | 0.31.11 | migration generation                                              |
| @libsql/client                  | 0.18.0  | embedded SQLite (ADR-004)                                         |
| react / react-dom               | 19.3.1  |                                                                   |
| vite                            | 8.3.8   |                                                                   |
| @vitejs/plugin-react            | 6.3.0   | peers vite ^8                                                     |
| tailwindcss / @tailwindcss/vite | 4.3.5   |                                                                   |
| tw-animate-css                  | 1.4.0   | shadcn animation utilities                                        |
| cn                              | 0.5.2   | replaces clsx + tailwind-merge                                    |
| @base-ui/react                  | 1.9.0   | shadcn base-nova primitives                                       |
| class-variance-authority        | 0.7.1   |                                                                   |
| lucide-react                    | 1.72.0  |                                                                   |
| @types/node                     | 26.6.6  |                                                                   |
| @types/react / @types/react-dom | 19.3.0  |                                                                   |

**Consequences.**

- `pnpm check` = lint + typecheck + test; CI runs it on ubuntu/macos/windows with Node 24.
- Upgrade TypeScript to 7 only when typescript-eslint supports it.
- Local dev machine currently runs Node 26 (works; engines allow >=24); CI pins 24.

## ADR-015 — Fail-closed dependency license audit with narrow existing exceptions

- **Date:** 2026-11-28
- **Status:** Accepted

**Context.** Phase 9 requires a license audit that fails on non-permissive or unknown packages. The existing dependency graph contains test/build/native transitive packages outside the conservative MIT/Apache-2.0/BSD/ISC policy, including the already accepted dev-only `axe-core` exception (ADR-006).

**Decision.** `pnpm license:audit` validates `pnpm licenses list --recursive --json` with Zod and fails closed. The normal allowlist is MIT, Apache-2.0, `Apache-2.0 OR MIT` (added 2026-12-16 for the dev-only Tauri CLI; ADR-017), BSD-2-Clause, BSD-3-Clause, ISC, and `(MIT OR CC0-1.0)`. Only exact package-name/license pairs may use the existing exceptions below; an exception never applies to another package or a changed license.

| Package                                                     | License                          | Scope/reason                                                                                                                                |
| ----------------------------------------------------------- | -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `axe-core`                                                  | MPL-2.0                          | Dev-only accessibility test dependency; ADR-006.                                                                                            |
| `lightningcss`, `lightningcss-*` platform binaries          | MPL-2.0                          | Unmodified Tailwind build/native transitive dependencies; file-level copyleft does not modify MinKai source.                                |
| `@img/sharp-win32-x64`                                      | Apache-2.0 AND LGPL-3.0-or-later | Optional prebuilt native Sharp component selected by platform; no native code is copied or linked into MinKai JavaScript.                   |
| `@img/sharp-libvips-*` platform binaries                    | LGPL-3.0-or-later                | Optional prebuilt libvips shared-library variants of the Sharp native component; no native code is copied or linked into MinKai JavaScript. |
| `@isaacs/nonrecursive-glob-match`, `lru-cache`, `minimatch` | BlueOak-1.0.0                    | Unmodified glob/cache transitives of patched `minimatch@11.0.1`.                                                                            |
| `tslib`                                                     | 0BSD                             | Unmodified TypeScript runtime helper transitive.                                                                                            |

Applies to all platform binaries of the named packages (@img/sharp-libvips-* and lightningcss-*), not only the platform where the exception was first observed. LGPL-3.0-or-later (sharp's libvips, loaded as a shared library) and MPL-2.0 (lightningcss, file-level copyleft, unmodified) are the same license obligation on every platform.

**Consequences.**

- GPL, unknown/unlicensed, new copyleft, and changed-license packages fail `pnpm check`.
- Exceptions are reviewed again on major dependency upgrades or when their scope changes.
- The unused runtime `shadcn` CLI was removed in Phase 9, eliminating its production transitive graph.

## ADR-002 — ComfyUI is integrated only over HTTP/WebSocket, never bundled

- **Date:** 2026-11-12
- **Status:** Accepted

**Context.** ComfyUI is the local execution engine for image/video workflows. It is licensed GPL-3.0 (verified from its LICENSE file; see REFERENCES.md). Bundling, copying, or linking GPL code would impose copyleft obligations on MinKai, which is Apache-2.0 (ADR-001).

**Decision.** MinKai never bundles, copies, vendors, or links ComfyUI code. ComfyUI runs as a separate, user-installed process. MinKai integrates exclusively through its documented HTTP/WebSocket server API, as an external client.

**Consequences.**

- Users install and run ComfyUI themselves; MinKai detects it, connects to it, and reports availability.
- No GPL code enters this repository.
- The integration surface is the ComfyUI server API only; its official docs are tracked in REFERENCES.md.
- Hardware-aware guidance must treat ComfyUI as optional.

## ADR-001 — License: Apache-2.0

- **Date:** 2026-11-12
- **Status:** Accepted

**Context.** MinKai is open source and wants broad adoption, including commercial use, while protecting contributors with an explicit patent grant. Our dependency policy allows MIT/Apache-2.0/BSD/ISC only (AGENTS.md rule 6).

**Decision.** Apache-2.0 for the whole repository. Attribution "Copyright 2026 Vansh Dhawan, Vecesta.co" appears in LICENSE and NOTICE; author metadata goes in package.json; the README carries the footer "Built by Vansh Dhawan · Vecesta.co".

**Consequences.**

- Compatible with our allowed dependency licenses; NOTICE carries required attributions.
- GPL-licensed code (e.g. ComfyUI) can never be copied in — see ADR-002.
- The patent grant and liability disclaimer apply to all contributions.
