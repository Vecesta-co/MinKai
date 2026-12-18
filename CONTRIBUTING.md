# Contributing to MinKai

Thanks for wanting to make MinKai better. This guide is short on ceremony and
long on the things that actually matter: working code, honest docs, and tests
that prove what they claim.

MinKai is **Apache-2.0** and inbound equals outbound: by submitting a pull
request you agree your contribution is licensed under Apache-2.0. There is no
CLA and no copyright assignment. Keep the existing `NOTICE` intact and add
attribution there for any third-party code or assets you introduce.

## Ground rules

- **Local-first, privacy-first.** The server binds only to `127.0.0.1`, API keys
  stay write-only in the vault, and nothing phones home. Changes that weaken
  those properties need a very good reason.
- **No bundled model weights, no bundled GPL code.** MinKai talks to ComfyUI
  over HTTP/WebSocket only. Never copy ComfyUI or other GPL code into this repo.
- **Be honest about verification.** If a feature is tested only against a mock
  or fake server, say so in the docs. Don't claim GPU or live-provider coverage
  that wasn't run.
- **One logical change per commit.** Small commits with clear messages are
  easier to review and revert.
- **Be decent.** Read [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md). Security issues
  go through [SECURITY.md](SECURITY.md), never public issues.

## Development setup

Requirements: Node 24+ (`.nvmrc` pins 24), pnpm 12 (`packageManager` pins
12.18.0), and Git. Python and ComfyUI are optional — the default demo runs
entirely on the local Mock provider with zero keys and no network calls.

```bash
git clone https://github.com/REPO_OWNER/minikai.git
cd minkai
pnpm install
pnpm dev
```

`pnpm dev` builds the shared workspace libraries and starts the Fastify API
(`http://127.0.0.1:8787` by default) plus Vite (`http://127.0.0.1:5173`). Open
the Vite URL. If you already built everything, `pnpm build` followed by
`pnpm --filter @minkai/server start` serves the production web app from the API
on loopback.

Useful checks while you work:

```bash
pnpm check          # lint, typecheck, contrast, catalog, license audit, all 936 tests
pnpm test           # build workspace libs + vitest run
pnpm test:e2e       # Playwright suite (fresh temp DATA_DIR + fake ComfyUI)
pnpm format:check   # Prettier
pnpm format         # Prettier --write
pnpm perf           # bundle, cold-start, and canvas performance budgets
```

## How to write a test

- **Unit and component tests** use Vitest. Co-locate `*.test.ts(x)` next to the
  code or under the package's `test/` folder. Server tests that need HTTP use
  Fastify's `inject`; everything touching the filesystem uses a temp directory.
- **UI tests** that render React use Testing Library and query by role or label
  the way a keyboard or screen-reader user would. Prefer accessibility-based
  queries over `data-testid` unless no label exists.
- **End-to-end tests** live in `tests/e2e/`. They boot a real server and Vite
  stack against a clean temp `DATA_DIR` plus `@minkai/fake-comfyui`, a recorded
  HTTP/WebSocket replay server. Mock the environment with fixtures — never hit
  a real ComfyUI, hosted API, or GPU from CI.
- **Security-sensitive changes** need a regression test (key redaction, SSRF,
  path traversal, CSP, bootstrap origin). See `apps/server/test/key-leak.test.ts`,
  `apps/server/test/ssrf.test.ts`, and `tests/e2e/served-web-csp.spec.ts`.

## Commit and PR flow

1. Open an issue first for anything larger than a bug fix, so scope is clear.
2. Branch from `main` (`feat/short-name`, `fix/short-name`, `docs/short-name`).
3. Make the change with tests and docs in the same branch.
4. Run `pnpm check`, `pnpm format:check`, and — if you touched the UI, API, or
   desktop shell — `pnpm test:e2e`.
5. Commit using Conventional Commits with an imperative summary:
   - `feat(canvas): ...`
   - `fix(vault): ...`
   - `docs(release): ...`
   - `test(llm): ...`
   - `chore(...)`, `refactor(...)`, `perf(...)`, `ci(...)`
6. Open a pull request and fill in the template. Link the issue it closes.
   User-facing changes need a `CHANGELOG.md` entry under `Unreleased`.
7. CI must be green on Linux, macOS, and Windows. A flaky test is treated as a
   bug: fix the root cause rather than retrying around it.

## Adding a provider, template, or built-in App

- **Providers** implement the `Provider` interface in
  `packages/providers/src/types.ts` and register in
  `apps/server/src/providers/registry.ts`. Hosted adapters must use the shared
  redirect-refusing HTTP client and default to the public-only SSRF policy.
- **ComfyUI templates** are API-format JSON plus a params/models map in
  `packages/workflows/src/templates/`. Add the matching catalog entry and fake
  server fixture. Templates stay `unverified` until a real-GPU pass is recorded
  in `docs/TESTING-LOCAL.md`.
- **Built-in Apps** live in `apps/server/src/apps/builtins.ts` and must run in
  zero-key Demo mode.

## Documentation

Docs are part of the product. Keep Mermaid diagrams in sync with the code they
describe, and link new pages from [docs/README.md](docs/README.md). Do not add
model weights, installer binaries, or local data directories to git.

## Questions

Open a discussion or issue — see [SUPPORT.md](SUPPORT.md). For security reports,
follow [SECURITY.md](SECURITY.md).
