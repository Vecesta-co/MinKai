# MinKai landing site

Static, self-contained GitHub Pages site for MinKai. No JavaScript, no CDN, no
external fonts, no cookies, no analytics. Everything resolves with relative
paths.

## Files

- `index.html` — single-page landing site: hero, real screenshots, real local
  pipeline outputs, features, architecture diagram (inline SVG), honest status,
  hardware requirements, install instructions, documentation links, footer.
- `styles.css` — dark theme, system-ui font stack, responsive breakpoints,
  reduced-motion support.
- `assets/brand/` — copies of `assets/brand/{logo,banner,favicon}.svg`.
- `assets/screenshots/` — copies of the 10 PNGs in `assets/screenshots/`.

## Preview locally

Open `index.html` directly, or serve the folder:

```sh
cd site
python -m http.server 4173
# http://127.0.0.1:4173
```

## Publishing

Before publishing, replace `REPO_OWNER` in `index.html` with the real GitHub
owner/org. Then enable GitHub Pages for the repository with the source set to
the `/site` folder on `main` (or copy `site/` to a `gh-pages` branch).

The site mirrors the claims in the root `README.md`, `docs/RELEASE.md`, and
`docs/KNOWN-ISSUES.md`. Keep them in sync if verification status changes.

Part of MinKai — by Vansh Dhawan / Vecesta.co. Licensed under Apache-2.0.
