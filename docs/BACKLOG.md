# MinKai - Backlog (Parking Lot)

> Ideas deferred to future phases. Not commitments; nothing here is implemented unless stated.

Part of MinKai - by Vansh Dhawan / Vecesta.co. Licensed under Apache-2.0.

Ideas parked here per AGENTS.md rule 10: do only the current phase. Phase hints are tentative.

## Phase 1 — Tooling

- Root package.json (author: Vansh Dhawan, Vecesta.co) + pnpm-workspace.yaml; `pnpm check` = lint + typecheck + tests
- TypeScript strict base config; ESLint; Prettier
- CI workflow in .github/workflows running pnpm check

## Phase 2+ — Core

- packages/shared: Zod schemas and typed errors
- ~~Hardware detection (systeminformation) and "what will run" rules in packages/catalog~~ — shipped in Phase 3 (vendor probes + fit engine)
- ~~Provider adapter interfaces and mock providers (packages/providers)~~ — shipped in Phase 4 (Provider interface, error taxonomy, deterministic Mock, key vault, catalog, job engine, asset store)
- ~~ComfyUI HTTP/WebSocket client (external process only, ADR-002)~~ — shipped in Phase 6 (typed client, templates + injection, preflight, fake-server tests; real-GPU pass pending)
- ~~OpenAI-compatible LLM adapter~~ — shipped in Phase 6 (kind `llm`, Enhance prompt with editable system prompts)
- ~~Hosted image/video adapters (user keys, write-only storage)~~ — shipped in Phase 5 (Higgsfield, fal.ai, Replicate REST adapters; contract-tested, opt-in live suite)
- SQLite + Drizzle schema and migrations (data/ directory)
- Server hardening: 127.0.0.1 bind, Host allow-list, session token, pino redaction, upload limits, path-traversal and SSRF guards

## Later — Product surfaces

- ~~Canvas graph schema, compiler, cache, and server runner~~ — core shipped during Phase 7; the interactive editor, project CRUD/import/export, Studio bridge, and 200-node gate completed with tag `phase-7`
- ~~Studio simple mode over Canvas~~ — Studio publishing and App forms shipped in Phase 8; the visual Canvas editor bridge shipped in Phase 7
- ~~Apps: workflow + generated simple form~~ — shipped in Phase 8 with seven Demo-ready built-ins, safe import preview/export, presets, cinema controls, and unified Library
- ~~Presets and structured cinema controls~~ — shipped in Phase 8 (ADR-014)
- Settings: masked key management (theme picker shipped in Phase 2; Providers page key vault shipped in Phase 4)
- Playwright e2e (from Phase 9); axe accessibility checks shipped in Phase 2
- ~~Packaging/distribution for desktop-local use~~ - Windows NSIS desktop shell shipped in Step 8b (ADR-016, ADR-017); macOS/Linux builds, signing/notarization, auto-update, and desktop CI remain parked below

## Parked during Phase 2 (2026-11-12)

- User-defined custom accents (upload/edit a theme file) and theme import/export
- Command palette: recent items, fuzzy synonyms, provider quick-actions
- Sidebar: resizable width, per-section collapse memory
- Toast action buttons (undo) once destructive operations exist

## Parked during Phase 3 (2026-11-12)

- Apple Silicon live free-VRAM estimate (currently `null`; could derive from memory pressure)
- Catalog benchmarks: replace estimated requirements with measured numbers per quantization (fp16/fp8/int4 variants)
- Windows AMD dedicated-VRAM probe (rocm-smi is Linux-only; generic fallback may under-report)
- Intel Arc dGPU detection via Level Zero (generic fallback only today)
- Live-stats history sparkline on the System page
- Per-GPU fit verdicts for multi-GPU setups (engine currently uses the primary GPU only)

## Parked during Phase 4 (2026-11-12)

- ~~Real provider adapters: hosted image/video APIs (user keys)~~ — hosted REST adapters shipped in Phase 5; ComfyUI HTTP/WebSocket client (ADR-002) and OpenAI-compatible LLM shipped in Phase 6
- Video generation end-to-end (catalog has a wan-2.1 t2v entry and the asset store accepts video MIME types, but no video adapter or player yet)
- Asset retention/GC: prune orphaned content-addressed files and thumbnails when jobs/assets are deleted; per-project storage quotas
- Video/audio thumbnails and richer asset previews (images get a sharp WebP thumbnail today)
- SSE reconnect beyond the replay ring buffer: `SseManager` keeps 100 events and replays those newer than the browser's `Last-Event-ID` on reconnect; a client that misses more than 100 events or reconnects after a server restart must still re-fetch job state over REST
- Per-provider concurrency config UI (limits are a server-side data map today) and a job history/queue page beyond the Studio demo
- Broader error-message redaction: provider errors are surfaced verbatim to the job record; scrub any upstream echo of credentials before real adapters land
- Image-to-image / inpainting UI over the existing `inputs` asset refs (the engine already resolves input assets, but Studio only does text-to-image)
- Master-key rotation UX in Settings (the `vault:rotate` CLI exists; no in-app flow or `.bak` cleanup reminder yet)

## Parked during Phase 5 (2026-11-13)

- Live provider verification: run `pnpm test:live` with real `FAL_KEY` / `REPLICATE_API_TOKEN` / `HIGGSFIELD_API_KEY` and promote adapters from `contract` to `live` once confirmed end to end
- Higgsfield request-body schema and signed reference-upload flow: confirm the exact `generate()` body (e.g. `width_and_height`/`quality` vs `aspect_ratio`) and `/files/generate-upload-url` against the full API reference, then mark VERIFIED (currently UNVERIFIED, REFERENCES.md)
- ~~ComfyUI HTTP/WebSocket client (ADR-002): the wizard's "local" path routes to System setup, but no real local execution adapter exists yet~~ — shipped in Phase 6 (local ComfyUI panel + execution bridge)
- ~~OpenAI-compatible LLM adapter (the `mock-llm` provider and `text` capability exist; no real adapter or chat surface)~~ — shipped in Phase 6 (Enhance prompt before/after in Studio)
- Video end-to-end in Studio: hosted video models (Replicate Seedance, Higgsfield motions) are wired through the param form, but no live video generation has been verified and the gallery player is basic
- Reference-image / image-to-image and inpainting UX beyond the current drag-drop input (capability routing exists; richer editing controls do not)
- Gallery at scale: virtualization/pagination beyond the 100-job history limit, bulk delete/export, and saved filter views
- Cost tracking: surface real per-provider credit/spend totals (Higgsfield credits are parsed; no aggregation or budget UI)
- Provider error redaction: scrub any upstream echo of credentials from `error` text before it is persisted (the UI already shows only one bounded line)

## Parked during Phase 6 (2026-11-15)

- Real-GPU verification: run `docs/TESTING-LOCAL.md` on real hardware and promote the four starter templates from `unverified` to verified; record GPU/driver/ComfyUI version and per-template timing
- DNS-rebinding pinning: the SSRF guard validates resolved addresses at configuration time and clients refuse redirects, but the connection itself is not pinned to the validated IP — pin at connect time for full protection
- ComfyUI model auto-detection beyond combo options: surface installed checkpoints/UNETs/VAEs in the model picker and let users choose a file other than the template default
- Custom workflow import: let users bring their own ComfyUI API-format JSON with a generated params map (today only the four bundled starters)
- Wan 2.2 VRAM/RAM estimates: refine the MinKai estimates with real benchmarks per quantization; the 8 GB "fits" figure is from the ComfyUI docs, RAM/recommended VRAM are ours
- LLM helper surface beyond Enhance prompt: negative-prompt enhancement, prompt translation, and a model picker fed by `/models` (today the model id is a settings field)
- ComfyUI auth header UX: the header name is a settings field and its value is the write-only provider key; a clearer "connected behind a proxy" indicator would help
- Video output previews: the asset store accepts video/webm and the gallery plays it, but there is no video thumbnail or frame scrubber yet

## Phase 7 — shipped (2026-12-12, tag `phase-7`)

- ~~P7.4: interactive @xyflow/react editor with typed connections, run-all/run-selected status, previews, cancel, undo/redo, copy/paste, multi-select, snapping, minimap, autosave, shortcuts, node search, and a recorded 200-node interaction measurement~~ — done
- ~~P7.5: project create/open/duplicate/delete and validated, size-limited JSON import/export~~ — done (the Library also exposes duplicate, export, and delete)
- ~~P7.6: Studio "Open in Canvas" builds the equivalent graph~~ — done; Phase 8's Publish as App remains a separate surface
- ~~P7.7: branch/merge cache proof, invalid-connection proof, 200-node gate, green checks, `phase-7` tag, and Phase Report~~ — done

## Post-Phase-7 polish

- ~~Run-status reducer mapped `canceled` to `skipped`~~ — done in `00ed30b`: `canceled` is its own terminal node state with a distinct theme-token badge, tooltip, summary count, and Cancel e2e assertion.
- ~~`use-autosave.ts` mixed its state machine with timer plumbing~~ — done in `91d7ebf`: state machine in `use-autosave.ts`, debounce/one-shot retry in `use-autosave-retry.ts`, shared types in `autosave-types.ts`; behavior unchanged.
- ~~Canvas node cache could serve one e2e spec from another~~ — done in `614a032`: `seededPrompt` appends the spec name so identical fixture prompts never collide; the prompt-variation band-aid is gone.
- ~~Canvas runs required GET polling because no terminal event existed~~ — done in `710cc34`: the server streams `canvas-run-complete` with the authoritative result; the client keeps one 5 s fallback GET and no longer polls.
- ComfyUI preflight returns `ok:false` when the SnapRef adapter is missing, even for text-only generation. Relax the check when the job's capability is text-to-image without a reference.
- The `studio-to-graph` converter and its catalog cross-check live in `apps/web`; move them to a shared package if the Studio → Canvas bridge grows beyond the current conversion surface.
- Studio (the landing route) and the app shell stay eager by design so first paint never waits on a route chunk; revisit only if a lighter shell or a deferred command palette becomes worthwhile.

## Parked during Phase 8 (2026-11-28)

- Visual App publisher from the Canvas editor, including multi-node field selection beyond the current Studio graph setup (coordinate with P7.4/P7.6)
- ~~Project open/duplicate/delete actions in the Library once P7.5 ships~~ — shipped in Phase 7
- App-file version migration beyond the existing graph v1→v2 hook, with conflict preview for future App schema changes
- Conditional App fields and richer cross-field constraints after real authoring workflows demand them
- Per-family cinema rule authoring UI; wording is data-editable today and snapshot-tested
- Library pagination/virtualization and bulk asset actions beyond the current 200-job caption lookup
- Demo video playback: Motion Study intentionally returns a representative image until a real video path is verified

## Parked during Phase 9 (2026-11-28)

- Normalize Prettier formatting across the 306 files reported by MK-P9-020 in a dedicated mechanical change; keep that cleanup separate from hardening fixes.

- Anima + SnapRef is verified on ComfyUI CPU mode with the GT 730 / 8 GB RAM machine: preflight 5/5 ok:true and a text-only generation at 30 steps / 1024² / er_sde / simple / seed 42 completed successfully (~2 h 22 m per image, ~5 min/step). Real-GPU verification deferred to hardware availability.
  Hardware requirements: minimum practical Nvidia RTX 3060 12 GB or better. GT 730 / 8 GB RAM works but is unusable (~2.5 h/image). Reference generation (SnapRefSimple active path) verified on CPU at 5 steps / 512x512. Quality verification deferred to a GPU with adequate VRAM (RTX 3060 12GB or better).

## Parked during Step 8b desktop (2026-12-16)

- macOS and Linux desktop builds: the shell has cross-platform code paths (process-group kill, `PR_SET_PDEATHSIG`, `chmod 0600`, non-NSIS bundle targets) but only the Windows x64 NSIS installer is built and smoke-tested. Verify bundling, resource locations, permissions, icons, and cleanup on both before publishing.
- macOS desktop verification deferred — requires a public repo for GitHub Actions macos-latest. Enable later by pushing to a public remote.
- Code signing and notarization: Windows installers are unsigned (no Authenticode); macOS would need Developer ID signing and notarization. Deferred until release distribution is planned.
- Desktop auto-update: no Tauri updater plugin, update endpoint, or signing key is configured; users update by installing a newer build manually.
- Desktop CI build: Rust + MSVC Build Tools + WebView2 and ~160 MiB of staged runtime/installer make hosted desktop CI heavy. Keep desktop builds local and document prerequisites until a dedicated release runner/workflow is justified.
- Desktop master-key rotation UI: the desktop app reuses `master.key` silently; rotating it still requires the server `vault:rotate` CLI, and losing the file makes stored provider keys unrecoverable.
