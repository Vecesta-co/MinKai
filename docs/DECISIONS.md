# Architecture Decision Records (ADR)

Newest first. Each ADR records context, decision, and consequences.

## ADR-005 — shadcn base-nova setup: manual deps, documented theme, no bundled font

- **Date:** 2026-11-12
- **Status:** Accepted

**Context.** `shadcn init` (style base-nova, neutral base color) wrote `components.json` but its dependency-install step crashed on this Windows machine (the CLI spawned a broken npm-global pnpm path). Two facts verified from the installed packages and official docs: `shadcn/tailwind.css` ships only keyframes/custom variants — the color tokens come from the preset, which the CLI fetches remotely; and the offered font `@fontsource-variable/geist` is OFL-1.1, outside our license policy (rule 6).

**Decision.** Install the runtime deps manually with exact pins (`cn`, `tw-animate-css`, `@base-ui/react`, `shadcn`; all MIT, LICENSE files read). Transcribe the default neutral theme (`:root`, `.dark`, `@theme inline` token map, radius scale) from the official shadcn theming docs into `apps/web/src/index.css`. Use the system font stack instead of Geist. `cn` replaces clsx + tailwind-merge (its documented purpose), so those two are not dependencies.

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
| vitest                          | 5.1.0   | `test.projects` (workspace file is legacy)                        |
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
| shadcn                          | 4.23.0  | CLI + runtime `shadcn/tailwind.css` (ADR-005)                     |
| cn                              | 0.5.2   | replaces clsx + tailwind-merge                                    |
| tw-animate-css                  | 1.4.0   | shadcn animation utilities                                        |
| @base-ui/react                  | 1.9.0   | shadcn base-nova primitives                                       |
| class-variance-authority        | 0.7.1   |                                                                   |
| lucide-react                    | 1.72.0  |                                                                   |
| @types/node                     | 26.6.6  |                                                                   |
| @types/react / @types/react-dom | 19.3.0  |                                                                   |

**Consequences.**

- `pnpm check` = lint + typecheck + test; CI runs it on ubuntu/macos/windows with Node 24.
- Upgrade TypeScript to 7 only when typescript-eslint supports it.
- Local dev machine currently runs Node 26 (works; engines allow >=24); CI pins 24.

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
