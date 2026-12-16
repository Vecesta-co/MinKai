# References

External sources we consult or depend on. Per AGENTS.md rules 4 and 6, every license below was read from the source's LICENSE file (via the GitHub license API, which reads the repo's license file, plus root-file listings where needed) — never from memory. Re-verify when adopting a source or bumping a major version.

Dependency policy: MIT/Apache-2.0/BSD/ISC only. GPL sources are external-process-only or read-only reference (ADR-002). **UNVERIFIED** means no license could be confirmed — treat as all-rights-reserved and do not copy code until clarified.

| Source                           | URL                                                            | License                             | How we use it                                                                                                            | Status                                                                                                                       |
| -------------------------------- | -------------------------------------------------------------- | ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------- |
| higgsfield-ai/app-templates      | https://github.com/higgsfield-ai/app-templates                 | None found (no LICENSE file)        | Inspiration for app-template UX patterns only; no code, assets, or text copied (rule 7)                                  | UNVERIFIED — repo exists but has no LICENSE file (root listing checked 2026-11-12)                                           |
| higgsfield-ai/skills             | https://github.com/higgsfield-ai/skills                        | MIT                                 | Reference for skill packaging patterns; any code reuse with attribution in NOTICE                                        | VERIFIED 2026-11-12                                                                                                          |
| higgsfield-ai/cli                | https://github.com/higgsfield-ai/cli                           | MIT                                 | Reference for CLI UX patterns; any code reuse with attribution in NOTICE                                                 | VERIFIED 2026-11-12                                                                                                          |
| higgsfield-ai/higgsfield-client  | https://github.com/higgsfield-ai/higgsfield-client             | Apache-2.0                          | Reference for API client design; any code reuse with attribution in NOTICE                                               | VERIFIED 2026-11-12                                                                                                          |
| higgsfield-ai/higgsfield-js      | https://github.com/higgsfield-ai/higgsfield-js                 | None found (no LICENSE file)        | Reference for SDK design only; no code copied until a license is confirmed                                               | UNVERIFIED — repo exists but has no LICENSE file (root listing checked 2026-11-12; THIRD-PARTY-NOTICES.txt is not a license) |
| Anil-matcha/Open-Generative-AI   | https://github.com/Anil-matcha/Open-Generative-AI              | MIT                                 | Inspiration for generative UI patterns; any code reuse with attribution in NOTICE                                        | VERIFIED 2026-11-12                                                                                                          |
| comfyanonymous/ComfyUI           | https://github.com/comfyanonymous/ComfyUI                      | GPL-3.0                             | Local execution engine as a separate, user-installed process; HTTP/WebSocket only, never bundled/copied/linked (ADR-002) | VERIFIED 2026-11-12                                                                                                          |
| ComfyUI official server API docs | https://docs.comfy.org/development/comfyui-server/comms_routes | GPL-3.0 (docs repo: Comfy-Org/docs) | Read-only reference for the server HTTP/WebSocket API contract; no docs text copied into this repo                       | VERIFIED 2026-11-12                                                                                                          |
| xyflow/xyflow                    | https://github.com/xyflow/xyflow                               | MIT                                 | Canvas node graph via @xyflow/react                                                                                      | VERIFIED 2026-11-12                                                                                                          |
| shadcn/ui                        | https://github.com/shadcn-ui/ui                                | MIT                                 | Component patterns in packages/ui (license file: LICENSE.md)                                                             | VERIFIED 2026-11-12                                                                                                          |
| Fastify                          | https://github.com/fastify/fastify                             | MIT                                 | Server framework (apps/server)                                                                                           | VERIFIED 2026-11-12                                                                                                          |
| Drizzle                          | https://github.com/drizzle-team/drizzle-orm                    | Apache-2.0                          | SQLite ORM and migrations                                                                                                | VERIFIED 2026-11-12                                                                                                          |
| systeminformation                | https://github.com/sebhildebrandt/systeminformation            | MIT                                 | Hardware detection (CPU/RAM/GPU/VRAM) for "what will run" guidance                                                       | VERIFIED 2026-11-12                                                                                                          |

## Phase 1 dependencies (added 2026-11-12)

Licenses read from each package's npm registry metadata (the `license` field, which mirrors the package LICENSE) and the GitHub license API for actions, on 2026-11-12. Versions pinned in ADR-003.

| Source                   | URL                                                    | License    | How we use it                                                                    | Status                                  |
| ------------------------ | ------------------------------------------------------ | ---------- | -------------------------------------------------------------------------------- | --------------------------------------- |
| TypeScript               | https://www.npmjs.com/package/typescript               | Apache-2.0 | Compiler (5.9.3; TS 7 blocked by typescript-eslint peers)                        | VERIFIED 2026-11-12                     |
| tsx                      | https://www.npmjs.com/package/tsx                      | MIT        | Server dev runner                                                                | VERIFIED 2026-11-12                     |
| Vitest                   | https://www.npmjs.com/package/vitest                   | MIT        | Unit/integration test runner                                                     | VERIFIED 2026-11-12                     |
| ESLint                   | https://www.npmjs.com/package/eslint                   | MIT        | Linting (flat config)                                                            | VERIFIED 2026-11-12                     |
| typescript-eslint        | https://www.npmjs.com/package/typescript-eslint        | MIT        | TypeScript lint rules                                                            | VERIFIED 2026-11-12                     |
| Prettier                 | https://www.npmjs.com/package/prettier                 | MIT        | Formatting                                                                       | VERIFIED 2026-11-12                     |
| eslint-config-prettier   | https://www.npmjs.com/package/eslint-config-prettier   | MIT        | Disables lint rules that conflict with Prettier                                  | VERIFIED 2026-11-12                     |
| @fastify/cors            | https://www.npmjs.com/package/@fastify/cors            | MIT        | CORS limited to the web origin                                                   | VERIFIED 2026-11-12                     |
| pino                     | https://www.npmjs.com/package/pino                     | MIT        | Structured logging with secret redaction                                         | VERIFIED 2026-11-12                     |
| pino-pretty              | https://www.npmjs.com/package/pino-pretty              | MIT        | Dev-only log prettifier                                                          | VERIFIED 2026-11-12                     |
| Zod                      | https://www.npmjs.com/package/zod                      | MIT        | Validation at every boundary                                                     | VERIFIED 2026-11-12                     |
| drizzle-kit              | https://www.npmjs.com/package/drizzle-kit              | MIT        | SQL migration generation                                                         | VERIFIED 2026-11-12                     |
| @libsql/client           | https://www.npmjs.com/package/@libsql/client           | MIT        | Embedded SQLite client (ADR-004)                                                 | VERIFIED 2026-11-12                     |
| libsql                   | https://www.npmjs.com/package/libsql                   | MIT        | Native SQLite engine with ABI-stable prebuilds (transitive)                      | VERIFIED 2026-11-12                     |
| React                    | https://www.npmjs.com/package/react                    | MIT        | Web UI                                                                           | VERIFIED 2026-11-12                     |
| react-dom                | https://www.npmjs.com/package/react-dom                | MIT        | Web UI rendering                                                                 | VERIFIED 2026-11-12                     |
| Vite                     | https://www.npmjs.com/package/vite                     | MIT        | Web dev server and build                                                         | VERIFIED 2026-11-12                     |
| @vitejs/plugin-react     | https://www.npmjs.com/package/@vitejs/plugin-react     | MIT        | React fast refresh                                                               | VERIFIED 2026-11-12                     |
| Tailwind CSS             | https://www.npmjs.com/package/tailwindcss              | MIT        | Styling (v4)                                                                     | VERIFIED 2026-11-12                     |
| @tailwindcss/vite        | https://www.npmjs.com/package/@tailwindcss/vite        | MIT        | Tailwind v4 Vite plugin                                                          | VERIFIED 2026-11-12                     |
| shadcn                   | https://www.npmjs.com/package/shadcn                   | MIT        | Component patterns only; runtime CLI/CSS dependency removed 2026-11-28 (ADR-005) | VERIFIED 2026-11-12; amended 2026-11-28 |
| cn                       | https://www.npmjs.com/package/cn                       | MIT        | Class name merging (clsx + tailwind-merge replacement)                           | VERIFIED 2026-11-12                     |
| tw-animate-css           | https://www.npmjs.com/package/tw-animate-css           | MIT        | Tailwind v4 animation utilities for shadcn components                            | VERIFIED 2026-11-12                     |
| @base-ui/react           | https://www.npmjs.com/package/@base-ui/react           | MIT        | Unstyled primitives backing shadcn base-nova components                          | VERIFIED 2026-11-12                     |
| class-variance-authority | https://www.npmjs.com/package/class-variance-authority | Apache-2.0 | Component variants                                                               | VERIFIED 2026-11-12                     |
| lucide-react             | https://www.npmjs.com/package/lucide-react             | ISC        | Icons                                                                            | VERIFIED 2026-11-12                     |
| @types/node              | https://www.npmjs.com/package/@types/node              | MIT        | Node type definitions                                                            | VERIFIED 2026-11-12                     |
| @types/react             | https://www.npmjs.com/package/@types/react             | MIT        | React type definitions                                                           | VERIFIED 2026-11-12                     |
| @types/react-dom         | https://www.npmjs.com/package/@types/react-dom         | MIT        | react-dom type definitions                                                       | VERIFIED 2026-11-12                     |
| pnpm                     | https://www.npmjs.com/package/pnpm                     | MIT        | Workspace package manager                                                        | VERIFIED 2026-11-12                     |
| actions/checkout         | https://github.com/actions/checkout                    | MIT        | CI checkout                                                                      | VERIFIED 2026-11-12                     |
| actions/setup-node       | https://github.com/actions/setup-node                  | MIT        | CI Node setup                                                                    | VERIFIED 2026-11-12                     |
| pnpm/action-setup        | https://github.com/pnpm/action-setup                   | MIT        | CI pnpm setup                                                                    | VERIFIED 2026-11-12                     |

## Phase 2 dependencies (added 2026-11-12)

Licenses read from the LICENSE files shipped in the installed packages on 2026-11-12.

| Source                 | URL                                                  | License | How we use it                                                    | Status              |
| ---------------------- | ---------------------------------------------------- | ------- | ---------------------------------------------------------------- | ------------------- |
| cmdk                   | https://www.npmjs.com/package/cmdk                   | MIT     | Command palette primitives (bundles MIT Radix dialog primitives) | VERIFIED 2026-11-12 |
| sonner                 | https://www.npmjs.com/package/sonner                 | MIT     | Toast system, themed via MinKai CSS variables                    | VERIFIED 2026-11-12 |
| react-router           | https://www.npmjs.com/package/react-router           | MIT     | Client routing (BrowserRouter, NavLink, Routes)                  | VERIFIED 2026-11-12 |
| @testing-library/react | https://www.npmjs.com/package/@testing-library/react | MIT     | Component tests (dev only)                                       | VERIFIED 2026-11-12 |
| jsdom                  | https://www.npmjs.com/package/jsdom                  | MIT     | DOM environment for component tests (dev only)                   | VERIFIED 2026-11-12 |
| axe-core               | https://www.npmjs.com/package/axe-core               | MPL-2.0 | Automated accessibility assertions in tests (dev only; ADR-006)  | VERIFIED 2026-11-12 |

## Phase 3 hardware probes (added 2026-11-12)

Per rule 4, every probe command, flag, and output key below was verified against official documentation or primary source before implementation. The vendor tools are **external, user-installed processes** invoked with argument arrays (never shell strings); nothing is bundled or linked, so their licenses do not reach MinKai (same pattern as ADR-002).

| Probe command                                                                                       | Verified against                                                                                                                                                                                                                | What was verified                                                                                                                                                                                                                  |
| --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `nvidia-smi --query-gpu=name,memory.total,memory.free,driver_version --format=csv,noheader,nounits` | NVIDIA docs (https://docs.nvidia.com/deploy/nvidia-smi/) and the nvidia-smi man page (https://man.archlinux.org/man/nvidia-smi.1.en)                                                                                            | Query field names, `--format=csv,noheader,nounits` syntax, memory values reported in MiB, `[N/A]` for unavailable fields                                                                                                           |
| `rocm-smi --showproductname --showmeminfo vram --json`                                              | ROCm SMI library source, `python_smi_tools/rocm_smi.py` (https://github.com/ROCm/rocm_smi_lib, MIT — license read via GitHub license API 2026-11-12)                                                                            | JSON shape: per-card `cardN` keys; `Card series` / `Card model` name fields; `VRAM Total Memory (B)` / `VRAM Total Used Memory (B)` in **bytes** (format strings `%s Total Memory (B)` / `%s Total Used Memory (B)` in the source) |
| `sysctl -n hw.memsize`                                                                              | Xcode man-pages mirror of the official macOS man page (https://keith.github.io/xcode-man-pages/sysctl.8.html)                                                                                                                   | `hw.memsize` returns total physical RAM in bytes                                                                                                                                                                                   |
| `system_profiler SPDisplaysDataType -json`                                                          | sudo.is macOS command reference (https://sudo.is/docs/macos) plus real-world output samples (https://gist.github.com/varenc/4df0789257c2c3e9cc18d5f8a1b1a445, https://gist.github.com/isshiki/0f94c9764c559fe99672d58e7c17b183) | `-json` flag; GPU entries under `SPDisplaysDataType`; name keys `sppci_model` / `spdisplays_chipset_model` / `_name`; Apple Silicon GPUs report no dedicated VRAM (unified memory)                                                 |
| systeminformation 5.33.19 `cpu()`, `mem()`, `graphics()`, `osInfo()`, `fsSize()`                    | Installed package + official README (https://github.com/sebhildebrandt/systeminformation, MIT)                                                                                                                                  | Return shapes; `controllers[].vram` in MB; `vramDynamic` marks dynamically allocated (shared) VRAM; `fsSize[].mount` for free-space lookup                                                                                         |

Probe licensing notes:

- `nvidia-smi` ships with the proprietary NVIDIA driver; it is invoked as an external process only. No NVIDIA code or assets enter this repo.
- `rocm-smi` comes from ROCm/rocm_smi_lib (MIT, verified above); also external-process-only.
- `sysctl` and `system_profiler` are macOS system utilities; external-process-only.
- AMD ROCm and Apple Silicon probes could only be tested with golden fixtures on this Windows dev machine (no real hardware available); see the Phase 3 report.

Model catalog note: `packages/catalog` requirements (min/recommended VRAM, RAM, disk) are **MinKai estimates for typical local inference (fp16/fp8)**, not vendor specifications. They are labeled as estimates in the UI and will be refined with real benchmarks in a later phase (docs/BACKLOG.md).

## Phase 4 dependencies (added 2026-11-12)

Licenses read from the LICENSE files shipped in the installed packages on 2026-11-12 (cross-checked against each package's npm `license` field). The key vault and content hashing use only Node built-ins (`node:crypto`), so they add no dependency.

| Source       | URL                                        | License    | How we use it                                                      | Status              |
| ------------ | ------------------------------------------ | ---------- | ------------------------------------------------------------------ | ------------------- |
| sharp        | https://www.npmjs.com/package/sharp        | Apache-2.0 | Image thumbnails (WebP) for the asset store                        | VERIFIED 2026-11-12 |
| pngjs        | https://www.npmjs.com/package/pngjs        | MIT        | Deterministic PNG synthesis for the Mock provider (no network/GPU) | VERIFIED 2026-11-12 |
| @types/pngjs | https://www.npmjs.com/package/@types/pngjs | MIT        | pngjs type definitions (dev only)                                  | VERIFIED 2026-11-12 |

Phase 4 notes:

- `sharp` ships libvips prebuilds; it is used only to resize/rasterize thumbnails on the server. Apache-2.0 is within the rule-6 allowlist.
- `pngjs` is a pure-JS PNG encoder/decoder (MIT). The Mock provider uses it to synthesize reproducible images from a seed so tests and Demo mode need no network, GPU, or real model weights.
- No real provider SDK is bundled in Phase 4: hosted/ComfyUI/LLM adapters are still to come (hosted REST adapters shipped in Phase 5 below; ComfyUI and LLM remain in docs/BACKLOG.md). The provider interface and error taxonomy are exercised against the deterministic Mock provider only.

## Phase 5 hosted providers (added 2026-11-13)

Phase 5 adds real hosted REST adapters (Higgsfield, fal.ai, Replicate). **No provider SDK is bundled.** The official `higgsfield-js` SDK ships no LICENSE (UNVERIFIED above), so it was read for reference only and the adapter is our own REST implementation; fal.ai and Replicate are small enough to call over REST directly. Every adapter passes a shared contract suite against mocked HTTP and is surfaced in the UI as "Contract-tested" — not live.

### Dependency

| Source | URL                                  | License | How we use it                                                                                                               | Status                                                        |
| ------ | ------------------------------------ | ------- | --------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| undici | https://www.npmjs.com/package/undici | MIT     | `MockAgent` replaces Node's global fetch dispatcher in the adapter contract suite so no real network is possible (dev only) | VERIFIED 2026-11-13 (LICENSE read from the installed package) |

### Provider API contracts

Each contract was re-verified against the official source on 2026-11-13. "VERIFIED" means the documented endpoints/auth/statuses match the adapter; it does **not** mean the adapter was run against the live API (no keys in CI — see the opt-in live suite below).

| Provider   | Verified against                                                                                                  | What was confirmed                                                                                                                                                                                                    | Status                                                                                                                                                                                                        |
| ---------- | ----------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Replicate  | https://replicate.com/docs/reference/http                                                                         | `Authorization: Bearer <token>`; `POST /v1/models/{owner}/{name}/predictions`; `GET /v1/predictions/{id}`; `POST /v1/predictions/{id}/cancel`; statuses starting/processing/succeeded/failed/canceled                 | VERIFIED 2026-11-13 — matches the adapter                                                                                                                                                                     |
| fal.ai     | https://fal.ai/docs/model-endpoints/queue (308 redirect from docs.fal.ai)                                         | `Authorization: Key <key>`; `POST https://queue.fal.run/{model_id}`; `GET .../requests/{id}/status`; `GET .../requests/{id}`; `PUT .../requests/{id}/cancel`; statuses IN_QUEUE/IN_PROGRESS/COMPLETED                 | VERIFIED 2026-11-13 — matches the adapter                                                                                                                                                                     |
| Higgsfield | https://docs.higgsfield.ai + higgsfield-js SDK README (https://github.com/higgsfield-ai/higgsfield-js, read-only) | `Authorization: Key id:secret`; poll `GET /requests/{id}/status`; per-request `status_url`/`cancel_url`; `completed` status; submit paths `/v1/text2image/soul` and `/v1/image2video/dop` (SDK `generate()` examples) | PARTIAL — auth/poll/cancel/status VERIFIED and submit paths aligned to the SDK; the request-body schema and signed reference-upload flow are UNVERIFIED (not documented on the pages reached; never run live) |

Phase 5 notes:

- Higgsfield submit endpoints were corrected from the earlier `/v1/text2image/soul-styles` and `/v1/motions` guesses to the SDK-documented `/v1/text2image/soul` and `/v1/image2video/dop`. The exact request body (e.g. the SDK's `width_and_height`/`quality` vs our `aspect_ratio`) and the `/files/generate-upload-url` signed-upload mechanism remain **UNVERIFIED**; the adapter is contract-tested only and the UI badge states it has not been run against the live API.
- `higgsfield-ai/higgsfield-js` has no LICENSE (default copyright): we may read it to confirm the API contract but copy no code. The adapter is an independent REST implementation (rule 7).
- Live verification is opt-in: `pnpm test:live` runs `packages/providers/test/live/hosted.live.ts` only when `FAL_KEY`, `REPLICATE_API_TOKEN`, or `HIGGSFIELD_API_KEY` is present; each suite skips otherwise and never runs in CI.
- The contract suite uses undici `MockAgent` with `disableNetConnect()`, so any unmocked request throws — no real network in CI (rule 8 and the Phase 5 spec).

## Phase 6 local ComfyUI bridge and LLM helper (added 2026-11-15)

Phase 6 adds the local ComfyUI bridge (`packages/providers/src/comfyui/`, `packages/workflows/`) and an OpenAI-compatible LLM helper (`packages/providers/src/llm/`). **No ComfyUI code is bundled, copied, or linked** — ComfyUI is GPL-3.0 and Python; the only coupling is its HTTP/WebSocket server API (ADR-002, ADR-013). A workspace-scanning test (`packages/providers/test/no-comfyui-code.test.ts`) fails CI if any Python file, ComfyUI module import, or ComfyUI dependency appears, and asserts the client's only third-party imports are `ws` and `zod`.

> **Runtime caveat:** every ComfyUI behavior below is proven only against `@minkai/fake-comfyui` (a recorded HTTP/WebSocket replay server) and mocked HTTP — **not** a real ComfyUI on a real GPU. The four starter templates are marked `unverified` until the manual pass in `docs/TESTING-LOCAL.md` is completed.

### Dependencies

| Source    | URL                                     | License | How we use it                                                           | Status                                                        |
| --------- | --------------------------------------- | ------- | ----------------------------------------------------------------------- | ------------------------------------------------------------- |
| ws        | https://www.npmjs.com/package/ws        | MIT     | WebSocket client for ComfyUI progress/executing/executed/error messages | VERIFIED 2026-11-15 (LICENSE read from the installed package) |
| @types/ws | https://www.npmjs.com/package/@types/ws | MIT     | ws type definitions (dev only)                                          | VERIFIED 2026-11-15                                           |

`undici` (MIT, Phase 5 above) is reused for the LLM adapter's mocked-HTTP tests. The HTTP transport uses Node's global `fetch`; no HTTP SDK is bundled.

### ComfyUI server HTTP routes

Verified against the official server docs (https://docs.comfy.org/development/comfyui-server/comms_routes and https://docs.comfy.org/development/comfyui-server/api-examples, read-only; GPL-3.0 docs repo). "Contract verified" means the documented route/shape matches the client; it does not mean a real ComfyUI was run.

| Route                                     | Method | What was confirmed                                                                                                | Client use                        |
| ----------------------------------------- | ------ | ----------------------------------------------------------------------------------------------------------------- | --------------------------------- |
| `/system_stats`                           | GET    | `system.comfyui_version`, `devices[].name/type/vram_total/vram_free`                                              | health, version, device discovery |
| `/object_info` and `/object_info/{class}` | GET    | node catalog; `input.required/optional`; combo inputs as `[[...options],{...}]` or V3 `["COMBO",{options:[...]}]` | node + model discovery, preflight |
| `/upload/image`                           | POST   | multipart `image`, `type=input`, `overwrite=true` → `{name, subfolder, type}`                                     | reference-image upload            |
| `/prompt`                                 | POST   | body `{prompt, client_id, prompt_id}` → `{prompt_id, number, node_errors}`; 400 body `{error, node_errors}`       | submit workflow                   |
| `/history/{prompt_id}`                    | GET    | `{outputs:{node:{images/gifs:[{filename,subfolder,type}]}}, status:{status_str, completed, messages}}`            | fetch outputs + status            |
| `/view?filename&subfolder&type`           | GET    | raw output bytes                                                                                                  | download outputs → Assets         |
| `/interrupt`                              | POST   | body `{prompt_id}`                                                                                                | cancel running prompt             |
| `/queue`                                  | POST   | body `{delete:[prompt_ids]}`                                                                                      | drop queued prompts               |
| `/ws?clientId={id}`                       | WS     | text frames `{type, data}`                                                                                        | progress + execution events       |

### ComfyUI WebSocket messages

Verified against https://docs.comfy.org/development/comfyui-server/comms_messages (read-only). Each `data` shape is Zod-validated; unknown event types (`status`, `progress_state`, custom-node events) and malformed frames are ignored and never change job state.

| Message type            | `data` fields used                                                             | Meaning                          |
| ----------------------- | ------------------------------------------------------------------------------ | -------------------------------- |
| `execution_start`       | `prompt_id`                                                                    | run began                        |
| `execution_cached`      | `prompt_id`, `nodes[]`                                                         | cached nodes skipped             |
| `executing`             | `prompt_id`, `node` (nullable)                                                 | current node (`null` = finished) |
| `progress`              | `prompt_id`, `value`, `max`, `node?`                                           | sampler progress → job progress  |
| `executed`              | `prompt_id`, `node`                                                            | node produced output             |
| `execution_success`     | `prompt_id`                                                                    | run completed                    |
| `execution_interrupted` | `prompt_id`, `node_id?`                                                        | run canceled                     |
| `execution_error`       | `prompt_id`, `node_id?`, `node_type?`, `exception_message?`, `exception_type?` | run failed                       |

### OpenAI-compatible LLM contract

Verified against Ollama (https://docs.ollama.com/openai) and LM Studio (https://lmstudio.ai/docs) OpenAI-compatibility docs; vLLM and hosted services expose the same surface. Default base URL `http://localhost:11434/v1` (Ollama). Bearer auth is optional for local servers.

| Route                     | Method | What was confirmed                                                                          | Client use                              |
| ------------------------- | ------ | ------------------------------------------------------------------------------------------- | --------------------------------------- |
| `{base}/models`           | GET    | `{data:[{id}]}`                                                                             | list models, validate credentials       |
| `{base}/chat/completions` | POST   | body `{model, messages:[{role,content}], temperature?}` → `{choices:[{message:{content}}]}` | Enhance prompt (system + user messages) |

Phase 6 notes:

- The LLM helper is provider kind `llm`: enhancement is a synchronous chat call, so `submit`/`poll`/`cancel` are unsupported by design. System prompts are editable files (`apps/server/prompts/enhance-image.md`, `enhance-video.md`).
- ComfyUI combo/model option lists are read from `/object_info`; preflight resolves a template's required model files against the discovered options and reports exactly which files are missing and where to put them. MinKai never downloads weights.
- All user-supplied provider base URLs pass the server SSRF guard (`apps/server/src/ssrf.ts`) before use; clients set `redirect: 'error'` so a redirect cannot bypass it. DNS-rebinding pinning at connection time is parked (BACKLOG).

## Phase 8 Apps, presets, and cinema controls (added 2026-11-28)

Phase 8 introduces no new package, external API, third-party asset, or copied implementation. The App, preset, graph, and cinema formats are MinKai-owned contracts in `packages/shared`; the built-in App prompts and UI copy are original. Existing React, Zod, Fastify, SQLite/Drizzle, and the Mock provider are reused, so their licenses and verification status are unchanged.

- `.minkai-app.json` is a strict versioned JSON document, not an executable plugin format. Shared browser/server parsing enforces the 512 KiB limit and rejects malformed JSON, executable-looking text, unsafe keys, non-plain/circular values, non-finite numbers, invalid defaults, and unknown versions.
- App import preview uses the existing graph compiler and model catalog to show the exact form and execution plan before persistence. Export/import equivalence is proven in `packages/shared/test/apps.test.ts` and `apps/server/test/apps-api.test.ts`.
- Cinema wording lives in Zod-validated JSON files under `packages/shared/src/cinema-rules/`; no third-party prompt templates or assets are used.
- All seven built-in Apps run against the deterministic Mock provider. No real hosted or local inference is claimed by these tests. Existing ComfyUI and hosted-provider UNVERIFIED caveats remain in force.

## Phase 9 hardening and test tooling (added 2026-11-28)

Official documentation consulted before configuring tooling: [Playwright introduction](https://playwright.dev/docs/intro), [Playwright web servers](https://playwright.dev/docs/test-webserver), [Vitest V8 coverage](https://vitest.dev/guide/coverage), [pnpm audit](https://pnpm.io/cli/audit), [pnpm licenses](https://pnpm.io/cli/licenses), [pnpm overrides](https://pnpm.io/settings/dependency-resolution#overrides), and [TanStack Virtual introduction](https://tanstack.com/virtual/latest/docs/introduction) / [Virtualizer API](https://tanstack.com/virtual/latest/docs/api/virtualizer).

| Source                  | URL                                                   | License       | How we use it                                                               | Status                                                             |
| ----------------------- | ----------------------------------------------------- | ------------- | --------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| @playwright/test        | https://www.npmjs.com/package/@playwright/test        | Apache-2.0    | Chromium/Firefox end-to-end journeys (dev only)                             | VERIFIED 2026-11-28; installed LICENSE read                        |
| @vitest/coverage-v8     | https://www.npmjs.com/package/@vitest/coverage-v8     | MIT           | V8 line coverage and thresholds (dev only)                                  | VERIFIED 2026-11-28; installed LICENSE read                        |
| minimatch               | https://www.npmjs.com/package/minimatch               | BlueOak-1.0.0 | Patched 11.0.1 override for vulnerable 10.x transitives                     | VERIFIED 2026-11-28; installed LICENSE.md read                     |
| zod (root tooling)      | https://www.npmjs.com/package/zod                     | MIT           | Validate pnpm's external license-inventory JSON                             | VERIFIED 2026-11-28; same pinned package as application boundaries |
| @tanstack/react-virtual | https://www.npmjs.com/package/@tanstack/react-virtual | MIT           | Windowed Gallery rendering for 5,000 assets (3.14.28; virtual-core 3.19.13) | VERIFIED 2026-11-28; official docs and installed LICENSE read      |

Dependency remediation uses exact pnpm overrides: `@esbuild-kit/core-utils>esbuild: 0.25.12` and affected `minimatch@>=7.0.0 <11.0.1` edges to `11.0.1`. `pnpm audit --json` reports zero vulnerabilities after remediation. The unused runtime `shadcn` package was removed; no source uses the custom variants from its CSS import.

`pnpm license:audit` is fail-closed and is part of `pnpm check`. Existing test/build/native transitive exceptions are enumerated and justified in ADR-015; GPL, unknown, and new non-permissive packages fail the gate.

## Notes

- `comfyanonymous/ComfyUI` now redirects to `Comfy-Org/ComfyUI`; the license file reads GPL-3.0 at `LICENSE` on `master`.
- The ComfyUI documentation source repo (`Comfy-Org/docs`) is GPL-3.0. Reading it to implement an HTTP/WebSocket client is fine; copying its text or code into MinKai is not.
- `higgsfield-ai/app-templates` and `higgsfield-ai/higgsfield-js` are public repos with no license grant. Under default copyright we may look but not copy. Re-check before any reuse.
- Related official docs page also consulted: https://docs.comfy.org/development/comfyui-server/api-examples (same docs repo, GPL-3.0).
- `@fontsource-variable/geist` (the font shadcn init offers) is OFL-1.1, outside the MIT/Apache-2.0/BSD/ISC policy (rule 6), so it was excluded; the web app uses the system font stack. The neutral theme CSS in `apps/web/src/index.css` was transcribed from the official shadcn theming docs (shadcn-ui/ui repo, MIT).
- `cn`, `tw-animate-css`, and `@base-ui/react` licenses were read from the LICENSE files shipped in the installed packages on 2026-11-12.
- `axe-core` is MPL-2.0, outside the rule-6 allowlist. It is a dev-only test dependency, never bundled into the shipped app, and MPL-2.0's file-level copyleft does not reach MinKai source files. The Phase 2 spec explicitly requires axe-based gallery checks. Recorded as an exception in ADR-006.
- Theme tokens use the CSS `light-dark()` function and `color-scheme` (CSS Color 5 / CSS Color Adjust 1, implemented in all evergreen browsers); accent files live in `packages/ui/themes/`, one per theme.

## Desktop runtime and build tooling (added 2026-12-16)

Step 8b adds a Tauri 2 shell (`apps/desktop`, Step 8b / ADR-017) and stages a production Node sidecar. Crate versions are pinned in `apps/desktop/src-tauri/Cargo.lock`; license fields were read from the crates' `Cargo.toml` in the local Cargo registry on 2026-12-16. Tauri's resource-map behavior was checked against the official [Embedding Additional Files](https://v2.tauri.app/develop/resources/) page (fetched 2026-12-16) and verified against the installed layout on Windows.

| Source                               | URL                                                                | License                                                         | How we use it                                                                                       | Status                                                                                             |
| ------------------------------------ | ------------------------------------------------------------------ | --------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| Tauri                                | https://tauri.app / https://docs.rs/tauri/2.13.1                   | Apache-2.0 OR MIT (2.13.1)                                      | Desktop shell window, webview host, resource resolution, app lifecycle                              | VERIFIED 2026-12-16 (crate license field and local source read; official resources docs fetched)   |
| tauri-build                          | https://docs.rs/tauri-build/2.8.1                                  | Apache-2.0 OR MIT (2.8.1)                                       | `build.rs` code generation for the shell                                                            | VERIFIED 2026-12-16 (crate license field read)                                                     |
| tauri-plugin-single-instance         | https://docs.rs/tauri-plugin-single-instance/2.5.5                 | Apache-2.0 OR MIT (2.5.5)                                       | Focus/unminimize the existing window when MinKai is launched again                                  | VERIFIED 2026-12-16 (crate license field and local source read)                                    |
| @tauri-apps/cli                      | https://www.npmjs.com/package/@tauri-apps/cli                      | Apache-2.0 OR MIT (2.13.1)                                      | Dev-only CLI for `tauri icon`, `tauri dev`, `tauri build`; not bundled into the app                 | VERIFIED 2026-12-16 (npm metadata; added to the permissive allowlist, ADR-015)                     |
| @tauri-apps/cli-win32-x64-msvc       | https://www.npmjs.com/package/@tauri-apps/cli-win32-x64-msvc       | Apache-2.0 OR MIT (2.13.1)                                      | Optional native CLI binary selected on Windows builds (dev only)                                    | VERIFIED 2026-12-16 (npm metadata)                                                                 |
| windows-sys                          | https://docs.rs/windows-sys/0.61.2                                 | MIT OR Apache-2.0 (0.61.2)                                      | Windows Job Object (`JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE`) and file DACL FFI for `master.key`        | VERIFIED 2026-12-16 (crate license field and local API signatures read)                            |
| getrandom                            | https://docs.rs/getrandom/0.3.4                                    | MIT OR Apache-2.0 (0.3.4)                                       | OS CSPRNG for the first-run 32-byte vault master key                                                | VERIFIED 2026-12-16 (crate license field and local source read)                                    |
| libc                                 | https://docs.rs/libc/0.2.191                                       | MIT OR Apache-2.0 (0.2.191)                                     | Unix `setsid`, process-group `kill`, Linux `PR_SET_PDEATHSIG`                                       | VERIFIED 2026-12-16 (crate license field read; code path UNVERIFIED on Unix)                       |
| serde / serde_json                   | https://docs.rs/serde/1.0.230 / https://docs.rs/serde_json/1.0.157 | MIT OR Apache-2.0 (1.0.230 / 1.0.157)                           | Parse the `MINKAI_READY` JSON handshake payload                                                     | VERIFIED 2026-12-16 (crate license fields read)                                                    |
| Node.js runtime (bundled `node.exe`) | https://github.com/nodejs/node/blob/main/LICENSE                   | MIT (Node.js plus third-party notices in its LICENSE; v26.12.1) | Unmodified Node binary copied into the installer to run the Fastify sidecar; not modified by MinKai | VERIFIED 2026-12-16 (official Node `LICENSE` fetched; bundled-Node redistribution noted in NOTICE) |

Desktop notes:

- `packages/catalog` stores model license metadata (`commercial` / `non-commercial`) only as catalog guidance; MinKai never bundles weights or model files, and users supply their own models under their respective licenses.
- The Tauri shell bundles no web code or IPC commands; Studio and its production CSP are served by the Fastify sidecar (ADR-016, ADR-017).
- macOS/Linux desktop builds, signing/notarization, auto-update, and a desktop CI job are deferred and marked UNVERIFIED in ADR-017 and docs/BACKLOG.md.
