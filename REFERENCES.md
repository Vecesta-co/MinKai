# References

External sources we consult or depend on. Per AGENTS.md rules 4 and 6, every license below was read from the source's LICENSE file (via the GitHub license API, which reads the repo's license file, plus root-file listings where needed) — never from memory. Re-verify when adopting a source or bumping a major version.

Dependency policy: MIT/Apache-2.0/BSD/ISC only. GPL sources are external-process-only or read-only reference (ADR-002). **UNVERIFIED** means no license could be confirmed — treat as all-rights-reserved and do not copy code until clarified.

| Source | URL | License | How we use it | Status |
| --- | --- | --- | --- | --- |
| higgsfield-ai/app-templates | https://github.com/higgsfield-ai/app-templates | None found (no LICENSE file) | Inspiration for app-template UX patterns only; no code, assets, or text copied (rule 7) | UNVERIFIED — repo exists but has no LICENSE file (root listing checked 2026-11-12) |
| higgsfield-ai/skills | https://github.com/higgsfield-ai/skills | MIT | Reference for skill packaging patterns; any code reuse with attribution in NOTICE | VERIFIED 2026-11-12 |
| higgsfield-ai/cli | https://github.com/higgsfield-ai/cli | MIT | Reference for CLI UX patterns; any code reuse with attribution in NOTICE | VERIFIED 2026-11-12 |
| higgsfield-ai/higgsfield-client | https://github.com/higgsfield-ai/higgsfield-client | Apache-2.0 | Reference for API client design; any code reuse with attribution in NOTICE | VERIFIED 2026-11-12 |
| higgsfield-ai/higgsfield-js | https://github.com/higgsfield-ai/higgsfield-js | None found (no LICENSE file) | Reference for SDK design only; no code copied until a license is confirmed | UNVERIFIED — repo exists but has no LICENSE file (root listing checked 2026-11-12; THIRD-PARTY-NOTICES.txt is not a license) |
| Anil-matcha/Open-Generative-AI | https://github.com/Anil-matcha/Open-Generative-AI | MIT | Inspiration for generative UI patterns; any code reuse with attribution in NOTICE | VERIFIED 2026-11-12 |
| comfyanonymous/ComfyUI | https://github.com/comfyanonymous/ComfyUI | GPL-3.0 | Local execution engine as a separate, user-installed process; HTTP/WebSocket only, never bundled/copied/linked (ADR-002) | VERIFIED 2026-11-12 |
| ComfyUI official server API docs | https://docs.comfy.org/development/comfyui-server/comms_routes | GPL-3.0 (docs repo: Comfy-Org/docs) | Read-only reference for the server HTTP/WebSocket API contract; no docs text copied into this repo | VERIFIED 2026-11-12 |
| xyflow/xyflow | https://github.com/xyflow/xyflow | MIT | Canvas node graph via @xyflow/react | VERIFIED 2026-11-12 |
| shadcn/ui | https://github.com/shadcn-ui/ui | MIT | Component patterns in packages/ui (license file: LICENSE.md) | VERIFIED 2026-11-12 |
| Fastify | https://github.com/fastify/fastify | MIT | Server framework (apps/server) | VERIFIED 2026-11-12 |
| Drizzle | https://github.com/drizzle-team/drizzle-orm | Apache-2.0 | SQLite ORM and migrations | VERIFIED 2026-11-12 |
| systeminformation | https://github.com/sebhildebrandt/systeminformation | MIT | Hardware detection (CPU/RAM/GPU/VRAM) for "what will run" guidance | VERIFIED 2026-11-12 |

## Notes

- `comfyanonymous/ComfyUI` now redirects to `Comfy-Org/ComfyUI`; the license file reads GPL-3.0 at `LICENSE` on `master`.
- The ComfyUI documentation source repo (`Comfy-Org/docs`) is GPL-3.0. Reading it to implement an HTTP/WebSocket client is fine; copying its text or code into MinKai is not.
- `higgsfield-ai/app-templates` and `higgsfield-ai/higgsfield-js` are public repos with no license grant. Under default copyright we may look but not copy. Re-check before any reuse.
- Related official docs page also consulted: https://docs.comfy.org/development/comfyui-server/api-examples (same docs repo, GPL-3.0).