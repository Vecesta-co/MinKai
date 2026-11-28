# Phase 9 Security Checklist

Verified on 2026-11-28 against the Phase 9 working tree. Every checked item has an automated regression test; commands and observed results are recorded below.

## Checklist

- [x] **API keys never appear in responses, SSE events, logs, errors, or plaintext persistence.** A canary key is exercised through configuration, listing, provider testing, a complete job, asset reads, and deletion; a deliberately leaky provider proves error redaction. See [key-leak.test.ts](../apps/server/test/key-leak.test.ts).
- [x] **The server binds only to loopback.** `HOST` accepts `127.0.0.1` or `::1` and rejects wildcard, private, hostname, and unspecified values before listening. See [config.test.ts](../apps/server/test/config.test.ts).
- [x] **The Host header allow-list is enforced.** Evil hosts and hostname-suffix tricks are rejected; supported local Host forms pass. See [security.test.ts](../apps/server/test/security.test.ts).
- [x] **CORS and same-origin bootstrap are enforced.** The web origin passes preflight, foreign origins receive no allow-origin header, and cross-origin bootstrap readers are rejected. See [security.test.ts](../apps/server/test/security.test.ts).
- [x] **Mutations require the per-session token.** Missing and incorrect tokens return 401; the launch token succeeds. See [security.test.ts](../apps/server/test/security.test.ts) and [providers-api.test.ts](../apps/server/test/providers-api.test.ts).
- [x] **Hosted-provider SSRF targets are public-only.** Loopback, RFC1918, shared/documentation/benchmark ranges, ULA, link-local, metadata, multicast, reserved, and IPv4-mapped private addresses are rejected. DNS results containing any non-public address are rejected. Stored settings are revalidated when a job constructs its provider. See [ssrf.test.ts](../apps/server/test/ssrf.test.ts), [providers-api.test.ts](../apps/server/test/providers-api.test.ts), and [jobs-engine-settings.test.ts](../apps/server/test/jobs-engine-settings.test.ts).
- [x] **Explicitly local providers retain LAN access.** ComfyUI and OpenAI-compatible endpoints may use loopback, RFC1918, and ULA addresses, but still reject metadata, link-local, multicast, reserved, credentials, query strings, fragments, and non-HTTP(S) schemes. See [ssrf.test.ts](../apps/server/test/ssrf.test.ts) and [providers-api.test.ts](../apps/server/test/providers-api.test.ts).
- [x] **Redirects cannot bypass URL validation or forward credentials.** JSON, empty-response, signed-upload, and byte-download requests default to `redirect: 'error'`; an unchecked redirect is never followed. See [http.test.ts](../packages/providers/test/http.test.ts).
- [x] **Upload content is sniffed.** Unsupported MIME types, unreadable bytes, and a PNG mislabeled as WebP are rejected before storage. See [assets-api.test.ts](../apps/server/test/assets-api.test.ts).
- [x] **Upload and asset sizes are bounded.** The base64 request schema rejects more than 14,000,000 characters, the API rejects decoded reference images over 10 MiB, the request body is capped at 16 MiB, and the asset store enforces its byte limit. See [schemas.test.ts](../packages/shared/test/schemas.test.ts), [assets-api.test.ts](../apps/server/test/assets-api.test.ts), and [assets-store.test.ts](../apps/server/test/assets-store.test.ts).
- [x] **Input-derived asset paths cannot traverse the storage root.** Original and thumbnail reads reject `../../` paths. See [assets-store.test.ts](../apps/server/test/assets-store.test.ts).
- [x] **Zip-slip is not applicable to the current import surface.** App and preset imports accept size-limited JSON text only; there is no ZIP/archive extraction path. Malformed, oversized, and malicious-looking JSON is rejected without persistence. See [apps-api.test.ts](../apps/server/test/apps-api.test.ts), [presets-api.test.ts](../apps/server/test/presets-api.test.ts), [apps.test.ts](../packages/shared/test/apps.test.ts), and [presets.test.ts](../packages/shared/test/presets.test.ts).
- [x] **Dependency vulnerability audit passes.** `pnpm audit --audit-level moderate` reports `No known vulnerabilities found`.
- [x] **License policy is enforced and tested.** The audit accepts only the documented permissive allowlist and exact exceptions; tests prove GPL, unknown, missing, and malformed inventories fail. `pnpm test:licenses` passes 4/4 and `pnpm license:audit` reports 334 packages with 8 approved exceptions. See [check-licenses.test.mjs](../scripts/check-licenses.test.mjs) and [check-licenses.mjs](../scripts/check-licenses.mjs).

## Evidence

```text
pnpm --filter @minkai/providers exec vitest run test/http.test.ts
Test Files 1 passed (1)
Tests 28 passed (28)

pnpm --filter @minkai/server exec vitest run test/ssrf.test.ts test/providers-api.test.ts test/jobs-engine-settings.test.ts
Test Files 3 passed (3)
Tests 29 passed (29)

pnpm --filter @minkai/server exec vitest run test/key-leak.test.ts test/security.test.ts test/assets-store.test.ts test/apps-api.test.ts test/presets-api.test.ts
Test Files 5 passed (5)
Tests 56 passed (56)

pnpm --filter @minkai/server exec vitest run test/assets-api.test.ts
Test Files 1 passed (1)
Tests 12 passed (12)

pnpm --filter @minkai/shared exec vitest run test/schemas.test.ts test/apps.test.ts test/presets.test.ts
Test Files 3 passed (3)
Tests 45 passed (45)

pnpm audit --audit-level moderate
No known vulnerabilities found

pnpm test:licenses
tests 4; pass 4; fail 0

pnpm license:audit
License audit: 334 packages, 8 approved exceptions.

pnpm check
Test Files 91 passed (91)
Tests 789 passed (789)
License audit: 334 packages, 8 approved exceptions.
```

The combined security-control command encountered a transient OneDrive `EBUSY` while `pnpm audit` and Vitest read `node_modules` concurrently. The affected upload/import suites were rerun sequentially and passed; no test was skipped or retried to hide a failure.

## Boundaries

- The local policy is selected explicitly by provider kind; the URL guard defaults to the stricter remote policy.
- Redirects are refused rather than followed and revalidated, so provider credentials and signed bytes cannot be forwarded to a new origin.
- Hosted adapter responses remain Zod-validated contract data. Live hosted APIs are still marked `contract`, not `live`; this checklist does not claim live-provider verification.
- ComfyUI runtime behavior is proven only against the fake server, as documented in [TESTING-LOCAL.md](TESTING-LOCAL.md).
