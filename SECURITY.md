# Security Policy

MinKai runs on your machine as a local-first studio: a loopback-only Fastify
server, a local AES-256-GCM key vault, and an optional Tauri desktop shell with
a Node sidecar. We take reports about those boundaries seriously.

## Reporting a vulnerability

**Do not open a public issue, discussion, or pull request for a security
report.** Public disclosure before a fix puts users at risk.

Email **vansh@vecesta.co** (placeholder — replace before publishing) with:

- a short description of the issue and its impact;
- affected version or commit (`v0.1.0-alpha`, tag or SHA) and OS;
- minimal reproduction steps or a proof of concept;
- relevant logs or screenshots, with real API keys and personal paths removed.

You should get an acknowledgement within a few days. This is a
maintainer-led open-source project without a paid security team or bug bounty,
so timelines are best-effort. We will coordinate disclosure with you and credit
you in the fix notes unless you prefer otherwise.

## Scope

In scope:

- **Local server boundary** — anything that lets a non-loopback host reach the
  API, bypasses the `Host` allow-list, CORS/same-origin bootstrap checks, or the
  per-session token on mutating requests.
- **Vault and key handling** — reading plaintext API keys from API responses,
  SSE events, logs, errors, crashes, or persisted plaintext; weakening the
  AES-256-GCM envelope or master-key file protection.
- **SSRF and provider requests** — bypassing the public-only URL policy for
  hosted providers, the local-provider restrictions, or redirect refusal.
- **Content Security Policy** — regressions that reintroduce `'unsafe-eval'` or
  inline script execution into the production web app.
- **Sidecar lifecycle and desktop shell** — sidecar escape, surviving processes
  after the shell exits, cross-origin navigation into the shell, or master-key
  exposure in the installed desktop app.
- **Asset and import handling** — path traversal, upload validation/size-limit
  bypasses, or unsafe parsing of App/preset/project imports.

Out of scope:

- Denial of service against the loopback server — MinKai is a single-user local
  app and does not defend against a hostile local process.
- Attacks that require physical access to an unlocked machine or an already
  compromised OS account.
- Model weight licensing (Anima, SnapRef, and other user-supplied models are
  your responsibility — see [TESTING-LOCAL.md](docs/TESTING-LOCAL.md)).
- Security of third-party providers, ComfyUI itself, or remote APIs you connect.

## Current hardening status

- **CSP:** MK-P9-006 is closed. Production uses `script-src 'self'` with no
  `'unsafe-eval'`; Zod's JIT probe is disabled via `apps/web/public/zod-config.js`,
  and the theme bootstrap is an external module. `style-src` keeps
  `'unsafe-inline'`. Covered by `tests/e2e/served-web-csp.spec.ts`.
- **Key-leak gate:** `apps/server/test/key-leak.test.ts` drives a canary key
  through configuration, listing, provider testing, a complete job, asset reads,
  and deletion, and asserts it never appears in responses, events, logs, or
  errors. The UI only ever displays masked last-4 values.
- **SSRF guard:** hosted-provider URLs default to a public-only policy (loopback,
  RFC1918, ULA, link-local, metadata, multicast, reserved, and IPv4-mapped
  private addresses are rejected; redirects are refused). Local providers may
  reach loopback and LAN targets but not metadata or link-local addresses. See
  `docs/SECURITY.md` and `packages/providers/test/http.test.ts`.
- **Loopback binding and request checks:** `HOST` accepts only `127.0.0.1` or
  `::1`; Host allow-list, Origin checks, and per-session tokens are enforced in
  the server's security hooks and covered by `apps/server/test/security.test.ts`.
- **Vault:** provider keys are encrypted at rest with AES-256-GCM; the master
  key lives in `MINKAI_MASTER_KEY` or a `0600`/user-only-DACL file and never
  leaves the server process. See [Vault and key handling](#vault-and-key-handling).
- **Verification status:** these controls are verified by unit, integration,
  and e2e tests on the current tree. Live hosted provider APIs remain `contract`
  tested, not live-verified. See [docs/RELEASE.md](docs/RELEASE.md) for the
  release evidence.

## Vault and key handling

D6 — how a user-supplied provider key becomes a masked last-4 value: plaintext
never crosses back out of the vault boundary.

```mermaid
flowchart LR
  User["User (Providers page)"] -->|"POST /api/providers/:id/key"| Route["Fastify provider route"]
  Route --> Vault["KeyVault"]
  Vault -->|"encryptSecret: AES-256-GCM, 12-byte IV"| DB[("provider_keys table<br/>envelope, last4, timestamps")]
  Master["Master key<br/>MINKAI_MASTER_KEY or data/master.key (0600 / user DACL)"] --> Vault
  Vault -->|"getKey (server-side only)"| Engine["Job engine / provider constructor"]
  Engine -->|"credentials in memory"| Provider["Provider adapter (outbound HTTP)"]
  Vault -->|"listMasked / MaskedKey"| API["GET /api/providers"]
  API -->|"providerId, last4, updatedAt — never plaintext"| User
```

- `apps/server/src/vault/crypto.ts` encrypts each secret as an AES-256-GCM
  envelope with a random 12-byte IV and stores the auth tag with the ciphertext.
- `apps/server/src/vault/master-key.ts` resolves the 32-byte master key from
  `MINKAI_MASTER_KEY` (64 hex chars) or `<DATA_DIR>/master.key`; the desktop shell
  creates the file on first run with user-only permissions. A malformed key is a
  hard startup error rather than silent regeneration.
- `KeyVault` (`apps/server/src/vault/store.ts`) is the only component that holds
  plaintext; routes hand it write-only inputs and receive masked values back.
  Rotation is supported through `rotate(newMasterKey)`.
- Key redaction in logs/errors and the write-only API shape are locked by the
  key-leak gate test described above.

## Safe harbour

We will not pursue legal action against researchers who make a good-faith
effort to follow this policy, avoid privacy violations and service disruption,
and give us reasonable time to fix the issue before publishing.
