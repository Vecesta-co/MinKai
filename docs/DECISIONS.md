# Architecture Decision Records (ADR)

Newest first. Each ADR records context, decision, and consequences.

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