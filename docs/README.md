# MinKai Documentation

> Index of MinKai's engineering, release, security, and verification documents.

Part of MinKai - by Vansh Dhawan / Vecesta.co. Licensed under Apache-2.0.

Start with the [README](../README.md) for the product overview, screenshots,
quick start, and hardware requirements. The pages below go deeper.

## Core

| Document                             | What it covers                                                                                                                   |
| ------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------- |
| [ARCHITECTURE.md](ARCHITECTURE.md)   | System design, packages, data flow, job engine, Canvas runner, provider layer, desktop shell, and Mermaid diagrams D1-D5, D7-D10 |
| [DECISIONS.md](DECISIONS.md)         | Architecture Decision Records, newest first (ADR-018 documentation conventions through ADR-001)                                  |
| [RELEASE.md](RELEASE.md)             | Release evidence for `v0.1.0-alpha`: verification status, deferred items, hardware requirements, install steps, licenses         |
| [TESTING-LOCAL.md](TESTING-LOCAL.md) | Manual pass for real ComfyUI hardware, Anima + SnapRef model files, and the D10 local-path diagram                               |
| [KNOWN-ISSUES.md](KNOWN-ISSUES.md)   | Defects and documented limitations found during hardening, with severity and resolution status                                   |
| [BACKLOG.md](BACKLOG.md)             | Ideas parked for future phases                                                                                                   |

## Quality, security, and operations

| Document                               | What it covers                                                                                                                         |
| -------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| [SECURITY.md](SECURITY.md)             | Security checklist, evidence, vault key handling (D6), SSRF/CSP/key-leak controls. Disclosure policy: [../SECURITY.md](../SECURITY.md) |
| [ACCESSIBILITY.md](ACCESSIBILITY.md)   | Axe route scans, color-contrast gate, and keyboard-only browser journeys                                                               |
| [PERFORMANCE.md](PERFORMANCE.md)       | Enforced bundle, cold-start, and canvas performance budgets plus local measurements                                                    |
| [CROSS-PLATFORM.md](CROSS-PLATFORM.md) | CI matrix, path portability, and what was observed locally versus what still needs a human operator                                    |

## Community and project files

- [CONTRIBUTING.md](../CONTRIBUTING.md) - development setup, tests, commit and PR flow
- [CODE_OF_CONDUCT.md](../CODE_OF_CONDUCT.md) - Contributor Covenant v2.1
- [SUPPORT.md](../SUPPORT.md) - where to get help and what to include
- [CHANGELOG.md](../CHANGELOG.md) - release history
- [AUTHORS.md](../AUTHORS.md) - project lead and contributors
- [CITATION.cff](../CITATION.cff) - how to cite MinKai
- [REFERENCES.md](../REFERENCES.md) - external sources and license verification
- [NOTICE](../NOTICE) and [LICENSE](../LICENSE) - Apache-2.0 attribution and terms

## Assets

- [assets/screenshots/](../assets/screenshots/) - real captures of the running
  app (1440x900 @2x, dark theme) and real local-pipeline outputs
- [assets/brand/](../assets/brand/) - logo, banner, and favicon SVGs
- `docs/screenshots/` - historical phase-by-phase captures from earlier
  development; superseded by `assets/screenshots/` for public docs

## Diagrams

All diagrams live inline in Markdown as Mermaid so they stay next to the text
they describe:

- D1 System architecture, D2 Generation data flow, D3 Canvas execution, D4 Job
  engine lifecycle, D5 Provider abstraction, D7 Desktop topology, D8 Database
  schema, D9 Onboarding flow, D10 Local model path - [ARCHITECTURE.md](ARCHITECTURE.md)
  (D10 also in [TESTING-LOCAL.md](TESTING-LOCAL.md) and the [README](../README.md))
- D6 Vault key handling - [SECURITY.md](SECURITY.md) and [../SECURITY.md](../SECURITY.md)
