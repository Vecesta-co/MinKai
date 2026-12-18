# Support

MinKai is a volunteer, maintainer-led open-source project. Help is
best-effort, community-driven, and free. There is **no paid support, no SLA,
and no guaranteed response time**.

## Where to get help

- **Questions, ideas, and show-and-tell:** open a GitHub Discussion (enable
  Discussions in the repository settings) or start with the
  [documentation index](docs/README.md).
- **Bugs and feature requests:** use the issue templates on GitHub. Please
  search existing issues first.
- **Security vulnerabilities:** **do not open a public issue.** Follow
  [SECURITY.md](SECURITY.md) and email the maintainer privately.
- **Code of conduct reports:** follow [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md).
- **Contributing:** read [CONTRIBUTING.md](CONTRIBUTING.md).

## What to include in a bug report

- MinKai version or tag (`v0.1.0-alpha`), commit SHA if running from source, and
  whether you use the desktop installer or `pnpm dev`.
- Operating system, architecture, RAM, and GPU/VRAM if relevant.
- Exact steps to reproduce, what you expected, and what happened.
- Whether the issue reproduces with the zero-key Mock provider or only with a
  hosted provider / local ComfyUI.
- Output of `pnpm check` (or `pnpm test`) if you're running from source, and
  `pnpm --version` / `node --version`.
- Relevant logs or screenshots with API keys, tokens, and personal paths removed.

## What not to expect

- Paid support, consulting, or a service-level agreement.
- Bundled model weights or help bypassing their licenses. MinKai never
  distributes weights; Anima Base v1 and SnapRef are non-commercial and are your
  responsibility to obtain and use legally.
- Support for running without the minimum hardware, or for live hosted provider
  accounts (ask the provider for billing/API issues).
- Guaranteed fixes on a deadline.

## Before you ask

- Run `pnpm check` and `pnpm format:check`; include failures verbatim.
- Try the same steps with a fresh temp `DATA_DIR` and the Mock provider to see
  whether the problem is provider-specific.
- Check [docs/KNOWN-ISSUES.md](docs/KNOWN-ISSUES.md) and
  [docs/RELEASE.md](docs/RELEASE.md) for documented limitations.
