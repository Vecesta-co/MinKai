# Backlog (parking lot)

Ideas parked here per AGENTS.md rule 10: do only the current phase. Phase hints are tentative.

## Phase 1 — Tooling

- Root package.json (author: Vansh Dhawan, Vecesta.co) + pnpm-workspace.yaml; `pnpm check` = lint + typecheck + tests
- TypeScript strict base config; ESLint; Prettier
- CI workflow in .github/workflows running pnpm check

## Phase 2+ — Core

- packages/shared: Zod schemas and typed errors
- ~~Hardware detection (systeminformation) and "what will run" rules in packages/catalog~~ — shipped in Phase 3 (vendor probes + fit engine)
- Provider adapter interfaces and mock providers (packages/providers)
- ComfyUI HTTP/WebSocket client (external process only, ADR-002)
- OpenAI-compatible LLM adapter
- Hosted image/video adapters (user keys, write-only storage)
- SQLite + Drizzle schema and migrations (data/ directory)
- Server hardening: 127.0.0.1 bind, Host allow-list, session token, pino redaction, upload limits, path-traversal and SSRF guards

## Later — Product surfaces

- Canvas node editor (@xyflow/react) and workflow execution (packages/workflows)
- Studio simple mode over Canvas
- Apps: workflow + generated simple form
- Settings: masked key management (theme picker shipped in Phase 2)
- Playwright e2e (from Phase 9); axe accessibility checks shipped in Phase 2
- Packaging/distribution for desktop-local use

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
