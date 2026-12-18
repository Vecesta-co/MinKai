## Summary

What changed and why? Link the issue it closes (`Closes #...`) if applicable.

## Type of change

- [ ] Bug fix
- [ ] Feature
- [ ] Documentation / assets only
- [ ] Refactor / performance / chore (no behavior change)
- [ ] Breaking change (describe below)

## Checklist

- [ ] `pnpm check` passes (lint, typecheck, contrast, catalog, license audit, tests)
- [ ] `pnpm format:check` passes
- [ ] Tests were added or updated for behavior changes
- [ ] `pnpm test:e2e` was run if the UI, API, or desktop shell changed
- [ ] Docs were updated (README, `docs/`, and Mermaid diagrams that touch this code)
- [ ] `CHANGELOG.md` has an entry under `Unreleased` for user-facing changes
- [ ] No API keys, personal data paths, model weights, or build artifacts are committed
- [ ] Security-sensitive changes include a regression test (key leak, SSRF, path traversal, CSP, origin checks)

## Testing

How did you verify this? Paste commands and results, or note what could not be
run (for example, real-GPU validation) and why.

## Screenshots

For UI changes, include before/after screenshots captured from the running app.
