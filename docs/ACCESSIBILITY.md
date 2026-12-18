# MinKai - Accessibility

> Accessibility evidence: axe route scans, color-contrast gate, and keyboard-only browser journeys.

Part of MinKai - by Vansh Dhawan / Vecesta.co. Licensed under Apache-2.0.

MinKai's Phase 9 accessibility gate combines routed axe scans, a separate color-contrast gate, and keyboard-only browser journeys. This is test evidence, not a claim of complete WCAG certification.

## Automated route matrix

`apps/web/test/axe.test.tsx` renders the real `App` shell and waits for each route's loaded state before scanning it.

| Route or state            | Covered content                                            |
| ------------------------- | ---------------------------------------------------------- |
| `/`                       | Studio prompt, controls, gallery, and shell                |
| `/canvas`                 | Current Canvas empty state                                 |
| `/apps`                   | App search, filters, cards, and actions                    |
| `/apps?app=lantern-study` | Selected App runner and generated form                     |
| `/library`                | Apps, presets, projects, assets, and search                |
| `/providers`              | Provider cards and write-only key entry                    |
| `/system`                 | Hardware profile, GPU details, warnings, and override form |
| `/settings`               | Appearance and welcome-tour controls                       |
| `/dev/components`         | Component gallery                                          |
| `/unknown-route`          | Wildcard Studio fallback                                   |
| First run                 | Welcome wizard and hardware summary                        |
| Command palette           | Open portal, searched outside the route container          |

Run the matrix:

```sh
pnpm --filter @minkai/web exec vitest run test/axe.test.tsx
```

Observed on 2026-11-28: **12 tests passed**. The scan found and fixed the Settings heading-order violation recorded as MK-P9-014.

jsdom cannot compute rendered colors, so axe marks color contrast incomplete rather than proving it. `pnpm contrast` is the separate WCAG AA color-pair gate and also runs inside `pnpm check`.

`axe-core` is a development-only MPL-2.0 exception under ADR-006. It is not imported by application code or included in the web bundle.

## Keyboard-only walkthrough

The automated walkthrough is `tests/e2e/accessibility.spec.ts`. It uses Tab, Shift+Tab, Enter, arrow keys, Ctrl/Cmd+A, Ctrl/Cmd+K, Escape, and typed text; it does not use mouse input.

### 1. First run

1. Open MinKai with no onboarding flag.
2. Expect focus on the `Welcome to MinKai` dialog.
3. Press Tab: `Skip setup` receives focus.
4. Tab to `Try a demo` and press Enter.
5. Expect focus to remain in the `Your first generation` dialog through repeated Tab and Shift+Tab traversal.
6. Press Escape: the dialog closes.

### 2. Skip link and command palette

1. Open Studio as a returning user.
2. Press Tab: `Skip to content` receives focus.
3. Press Enter, then Tab: focus enters `<main>`.
4. Press Ctrl/Cmd+K: the command input receives focus.
5. Type `canvas` and press Enter: Canvas opens.
6. Tab to `Open command palette` and press Enter.
7. Press Escape: the palette closes and focus returns to `Open command palette`.

### 3. App form and image viewer

1. Open `/apps?app=cinematic-shot`.
2. Tab to `Scene`; use Ctrl/Cmd+A and type a new prompt.
3. Tab to `Detail`; use an arrow key to change the native select.
4. Press Shift+Tab: `Scene` receives focus again.
5. Tab through `Seed` to `Run App` and press Enter.
6. Wait for `Run result`, then open Studio.
7. Tab to the generated image's `Open …` button and press Enter.
8. Expect focus on `Close`; Tab and Shift+Tab must remain inside the image viewer.
9. Press Escape: the viewer closes and focus returns to the image button.

ArrowLeft/ArrowRight image navigation is additionally covered by `apps/web/test/gallery.test.tsx`.

### 4. Mobile navigation

1. Use a 390 × 844 viewport.
2. Tab to `Open navigation` and press Enter.
3. Expect focus on `Close navigation`.
4. Tab and Shift+Tab repeatedly: focus must remain in the navigation dialog.
5. Press Escape: the drawer closes and focus returns to `Open navigation`.

## Reproduction and evidence

Build the browser-service stack and run every journey:

```sh
pnpm test:e2e
```

Run only the keyboard walkthrough after the services have been built:

```sh
pnpm exec playwright test tests/e2e/accessibility.spec.ts --project=chromium
pnpm exec playwright test tests/e2e/accessibility.spec.ts --project=firefox
```

Observed on 2026-11-28:

- Chromium: **4 passed**.
- Firefox: **4 passed**.
- Related web regressions (`axe`, app shell, gallery, onboarding): **41 passed** with `pnpm --filter @minkai/web exec vitest run test/axe.test.tsx test/app-shell.test.tsx test/gallery.test.tsx test/onboarding.test.tsx`.
- Full `pnpm check`: **92 test files and 799 tests passed**; all six accents in both modes passed AA contrast, and the license audit passed.

The browser tests found and fixed modal focus defects recorded as MK-P9-015.

## Limits and follow-up

- Chromium and Firefox are covered; Safari and WebKit are not yet part of the browser matrix.
- The automated checks do not replace a screen-reader user study or prove every WCAG success criterion.
- `/canvas` currently exposes the Phase 7 empty state. Interactive Canvas keyboard behavior cannot be certified until the editor carry-over is implemented (MK-P9-006).
- Theme/accent color pairs are gated separately by `pnpm contrast`; browser zoom, reflow, forced-colors, and reduced-motion behavior remain manual review items.
