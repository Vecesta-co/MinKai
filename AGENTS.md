# MinKai — Agent Rulebook

1. Identity: MinKai by Vansh Dhawan, Vecesta.co. Author/attribution appears in LICENSE, NOTICE, package.json (author), README footer.
2. Workflow loop for every task: (a) restate the task in 2 lines, (b) list the files you will touch, (c) implement the smallest slice, (d) run `pnpm check` (lint + typecheck + tests), (e) fix until green, (f) commit. Never say tests pass without running them and showing the command and result. If something cannot be run, say so.
3. Quality bar: TypeScript strict, no `any` without a justified comment; Zod validation at every boundary (HTTP, env, files, provider responses); typed errors, no empty catch; files under 300 lines with one responsibility; pure functions and dependency injection for I/O so everything is testable; no dead code; comments explain why.
4. Truthfulness: never invent an external API, flag, endpoint or package. Read the official docs or README first and note it in REFERENCES.md. If you cannot verify, build behind an interface with a mock and mark it UNVERIFIED in the Phase Report.
5. Security: server binds 127.0.0.1; Host-header allow-list plus per-session token; no secrets in git, logs or API responses (API keys are write-only; the UI only sees masked values); spawn processes with argument arrays, never shell strings; validate and size-limit uploads; path-traversal guard on every path derived from input; SSRF guard on user-supplied URLs.
6. Dependencies: well-maintained, MIT/Apache-2.0/BSD/ISC only. Record each in REFERENCES.md. Never copy GPL code. ComfyUI only over HTTP/WebSocket.
7. Originality: our own design, name and copy. No Higgsfield logos, assets or text. Code from other repos only if its license permits, with attribution in NOTICE.
8. Testing: Vitest for unit/integration, Testing Library for UI, Playwright for e2e (from Phase 9), fixtures for anything environment-specific, mock providers. A flaky test is a bug: fix the root cause, never retry-and-ignore.
9. Git: Conventional Commits, one commit per task, tag `phase-N` at the end of each phase.
10. Scope: do only the current phase. Park ideas in docs/BACKLOG.md.
11. Phase Report (print at the end of every phase): Done (mapped to tasks) / Evidence (exact commands and results) / Gate checklist (PASS or FAIL each) / UNVERIFIED items and assumptions / Known issues / Risks for the next phase.
12. Context hygiene: at the start of every session re-read AGENTS.md and docs/ARCHITECTURE.md and run `git log --oneline -20`.
