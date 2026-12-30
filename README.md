# Portfolio

One-page portfolio built with [Astro](https://astro.build). The build is static, so it can be hosted anywhere.

```
npm install
npm run dev      # http://localhost:4321
npm run build    # static site in dist/
npm test         # builds, then checks dist/ (tests/*.test.mjs; in Playwright's Chromium, CHROME=... to override)
npx playwright-core install chromium   # once, and after a playwright-core update
npm run fonts:google  # re-download the self-hosted Google Fonts into public/fonts/google/ (after changing FAMILIES)
```

## Where things live

| Path | What |
|---|---|
| `src/data/site.ts` | **All content**: name, bio, links, experience, projects, and each demo's URL (`href`) |
| `src/styles/global.css` | Palette tokens (top of file), layout, CRT styling |
| `src/scripts/ascii-field.ts` | Live ASCII backgrounds. The hero uses a lattice of rotating bars (after play.core's `sdf/rectangles`) that turn toward the pointer; contact uses large melting boxes. `SCENES` at the bottom tunes them. Glyphs are set once in an atlas and only changed cells are repainted: setting text every frame took most of Safari's main thread |
| `src/lib/ascii-type.ts` + `src/scripts/ascii-name.ts` | The name in ANSI Shadow block letters (generated at build time from `profile`), plus the pointer shimmer |
| `src/scripts/dashboards.ts` | The static TV screens, one renderer per `Preview` in site.ts (HTML+SVG at 640×480, placeholder data) |
| `resume/resume.html` | The résumé behind `public/gerardo-sanchez-resume.pdf`; see below |
| `.claude/skills/portfolio-change/` | Checklist for agents: where a demo, experience or copy change has to propagate |
| `src/scripts/tv-wall.ts` | TV stack: power-on, live ticking, hover details, and the zoom into a dashboard |
| `src/components/Work.astro` | TV layout: which set goes where, size, casing (`sets`) |
| `src/components/Apps.astro` + `src/scripts/phone-apps.ts` + `src/styles/phone.css` | The phone apps: each in an iPhone drawn in CSS on wide screens, on a poster on phones. On a computer scrolling tells each one's story in pictures of the app (`public/apps/`): `draw()` moves the phone (flat on: it is a drawing, so it never turns) and `TOUR` (`src/scripts/tour.ts`) says which screen of the app goes with each step. Pointing at the phone starts the real app on that screen, and a click takes it over. With reduced motion they stand side by side |
| `src/components/Twin.astro` + `src/pages/{en,es}/twin.astro` | The twin: a static, script-free copy of the whole page (hero, About, Experience, Work index, Contact), built from `site.ts`, that gsanchez.me's own channel plays (noindex, not in the sitemap; ~6 KB gzipped, fonts from cache). Step inside on that channel scrolls back to the top instead of opening it. Layout changes to those sections should show up here too |
| `src/layouts/Base.astro` + `--screen-h` in `global.css` | The screen height that the one-page site lays out with. On touch screens an inline script pins it in px and refits it only for what a toolbar can't do (a new width, a height more than 150px off, a restore from the back-forward cache), so a browser toolbar showing or hiding can't resize the page (#35). Size its sections with `var(--screen-h)`, not `vh`/`svh`/`dvh`; `tests/toolbar-jump.test.mjs` guards it. The demos, the 404 page and the twin are single screens of their own and still use `100svh` |
| `src/scripts/scroll-log.ts` | The phone test for #35: open the page with `?scroll-log` and a strip at the bottom counts scroll jumps and what came just before them (a resize, a height change, a script's scroll or focus); `&fx=off` also switches off the ASCII fields, filters and animations. "Copy log" puts it on the clipboard. Loaded only with the flag |
| `src/scripts/scramble.ts` | Decode-on-scroll and hover text effects (overlay, so layout never shifts) |

## Browsers

`tests/browsers.test.mjs` runs the page in Chromium, Firefox and WebKit under the CSP it ships with. It uses Playwright's own browsers and skips any that aren't installed:

```
npx playwright-core install chromium firefox webkit
```

## Security

- `public/_headers`: an enforced CSP that allows inline scripts only by hash and one outside script, Cloudflare Web Analytics, plus the other security and cache headers. `npm run sync:money` rewrites the Money on Rails hashes; `npm test` fails if any hash is out of date.
- `.npmrc` keeps dependencies from running install scripts (the demo syncs do the same), and `scripts/build-env.mjs` keeps this shell's tokens and SSH agent out of the demo builds.
- `.github/workflows/security.yml` fails on a known vulnerability (`npm audit`), a package whose registry signature doesn't verify, or a secret anywhere in the history (gitleaks). It runs on every PR and push to `main`, and every Monday, since advisories appear without the code changing.
- `.github/dependabot.yml` proposes npm and GitHub Actions updates weekly, once a release is a week old. Node's version is by hand: keep `.nvmrc` on the latest 22.x security release.
- `overrides` in `package.json` moves `svgo` onto patched `css-select`, `css-what` and `domutils`. Drop it once `svgo` depends on them itself (`npm audit` stays clean without it).
- `tests/supply-chain.test.mjs` fails if the install-script block, the lockfile's integrity hashes, the pinned actions or the CSP's restrictions are loosened.
- `/.well-known/security.txt` is renewed by each build and expires after a year without one.
- `tests/untrusted-text.test.mjs` fails if a tracked file hides text from people that an AI agent would still read.

## Powdr and Budget demos

`public/demos/powdr/`, `public/demos/budget-app/` (Budget's phone app) and `public/demos/budget/` (its web app) are committed builds of two private repos, on invented data kept in the browser's memory. Don't edit them by hand. `scripts/demos/` holds what each one swaps in: Powdr's phone database and sync, Budget's API client, router, phone storage and dialogs. The sync stops if the app no longer has the code it replaces.

```
npm run sync:powdr                                # clones the app; POWDR_REF picks the branch
npm run sync:budget                               # both of Budget's
POWDR_DIR=../path/to/checkout npm run sync:powdr   # or builds what's committed in a local checkout (BUDGET_DIR for Budget)
```

## App Tarimas demo

`public/demos/tarimas/` is the committed demo build of App Tarimas (a separate repo), served at `/demos/tarimas/`. Don't edit it by hand; rebuild it with:

```
npm run sync:tarimas                                   # clones the app's main branch
TARIMAS_DIR=../path/to/checkout npm run sync:tarimas   # or builds a local checkout
```

## Pictures of the demos

Until a live demo starts, a picture of it stands in (`src/scripts/calm.ts` says when it may start). After any sync, take the pictures again: `npm run build && npm run preview`, then `npm run og:images -- http://localhost:4321 stills`, and commit `public/tv/` and `public/apps/`. Dates in them are the day they were taken, until the live demo takes over.

## Résumé

`public/gerardo-sanchez-resume.pdf` is printed from `resume/resume.html`, whose facts follow `src/data/site.ts` (it may be terser, never contradict it). It is public: no phone number. After editing the HTML:

```
npm run resume                          # in Playwright's Chromium; fails if it runs past one page
CHROME=/path/to/chrome npm run resume   # another browser
```

## Palette

Sampled from *Cyberfeminism Index* (Inventory Press, 2023, design by Laura Coombs): green `#4DE74C`, off-white `#F2F4F0`, ink `#0B0C0B`.

## Wiring a demo

Set `href` on the project in `src/data/site.ts`. Links starting with `#` zoom into the mockup and show a "coming soon" bar. A real URL (`/demos/x` or `https://…`) opens after the zoom. When real screenshots exist, they can replace the mockups in `dashboards.ts`.
