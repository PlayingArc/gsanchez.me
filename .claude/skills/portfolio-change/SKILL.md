---
name: portfolio-change
description: Use when adding, renaming or removing a demo or case study on gsanchez.me, editing experience, about or role copy, or updating the résumé. Propagates the change to every place it shows up.
---

# Changing the portfolio

One change **propagates** everywhere it shows up: both locales, the TV, the résumé, the routes. A change is done when no surface still shows the old fact. Read `CONTEXT.md` first: its words (Case study, Internal work, TV, Channel) are the vocabulary for copy, comments and commit messages.

## 1. Classify the change

Name the change and pick its rows from the propagation map below. Work in a worktree branched from `origin/main`.

Done when: you have the list of rows (and files) this change touches.

## 2. Edit the source of truth

`src/data/site.ts` holds every string a visitor reads, in `copy.en` and `copy.es`. Edit **both** locales in the same commit, with the same facts (names, dates, numbers, claims).

- Role: `profile.role` (kept in English in both locales).
- About: `about`, `pitch`, `statement`, `now`.
- Experience: `experience.jobs` (start, end, role, company, summary, tags). Internal work is described here only, never linked or given a channel.
- Phone apps: `apps.projects` (iOS and Android apps; `href` plays live in the iPhone once pointed at, `web` links a web version, `shot` is its first picture, with `-2` to `-4` beside it for the features, `tint` its poster colour, `features` the three captions of its scroll story, each with a screen in `TOUR` in `src/scripts/tour.ts`). They aren't channels.
- Shown work on the web: `work.projects`. `kind` is `Case study` / `Caso de estudio`. `href` starting with `/` plays live on the TV. The last channel is the site itself (`preview: 'twin'`, `href` `/<locale>/twin/`, which plays on the screen; its Step inside and index row go back to `#top` instead); "n live demos" counts the others (`demoCount`).

Done when: `git diff src/data/site.ts` shows the same change in `en` and `es`.

## 3. Propagate

Walk every row the change touches. Each row lists what to edit; the derived ones only need checking.

| Surface | Where | Add / rename / remove a demo or case study | Other changes |
|---|---|---|---|
| TV screen | `Preview` type in `src/data/site.ts`, plus a renderer in the `RENDER` map in `src/scripts/dashboards.ts` | add or drop the key and its renderer; rename its labels; a live demo also has a picture at `public/tv/<key>.webp`, listed in `scripts/og-images.mjs` | — |
| Poster (phones) | `POSTER` in `src/data/site.ts`: the project's colour, by `Preview` key, with ink set on it; the title breaks after its first word | add, rename or drop its colour, taken from the work itself; look at it at 390px wide in both locales | — |
| Phone apps | `src/components/Apps.astro`, derived from `apps.projects`; pictures in `public/apps/` from `scripts/og-images.mjs` | add its pictures; look at it at 1440px and 390px in both locales | — |
| Channel keys | `CRT.keys` in `src/scripts/crt-set.ts` has 4 keys; `Work.astro` only gives keys to the first 4 channels | check the new channel is still reachable (tuner, +/−) | — |
| Index table, hero count, Work count | derived from `work.projects` in `src/components/Work.astro` and `heroIndex()` / `demoCount()` in `src/data/site.ts` (the site's own channel isn't counted as a demo) | check only | — |
| Twin | `src/components/Twin.astro`, the static copy of the whole page that gsanchez.me's channel plays; its copy comes from `site.ts`, its CSS is a compact copy of `global.css` | keep the site's channel last | layout or markup change to the header, hero, About, Experience, Work index or Contact: check the twin still matches (`/en/twin/`, `/es/twin/`); keep it script-free and light |
| Experience count, JSON-LD job title | derived from `experience.jobs` (`Hero.astro`, `OnePage.astro` uses `jobs[0].role`) | — | check only |
| Page title | `OnePage.astro` uses `profile.role` | — | role change: check only |
| Demos (all built from their own repos) | `public/demos/powdr/` (`npm run sync:powdr`), `public/demos/budget-app/` and `public/demos/budget/` (`npm run sync:budget`), `public/demos/tarimas/` (`npm run sync:tarimas`), `public/{en,es}/demos/money-on-rails/` (`npm run sync:money`) | rebuild with the sync script, then retake the pictures that stand in for it (`npm run og:images -- http://localhost:4321 stills`); never hand-edit. What the Powdr and Budget demos swap in lives in `scripts/demos/` | — |
| Sitemap | `bilingual` / `single` lists in `src/pages/sitemap.xml.ts` | add, rename or drop its paths | — |
| Share images | `public/og/<name>-<locale>.png`, referenced from the demo's `Base` `image` and redirect page; shots listed in `scripts/og-images.mjs` | add the `shoot(...)` line and regenerate | hero copy change: regenerate `home-*` |
| Intro card | `src/data/demo-intros.ts`, only if it exists (it lands with PR #65, `feat/demo-chrome`) | add, rename or drop the `DemoId` and its intro in both locales; `title` matches site.ts | update `what`/`why` if the pitch changed |
| Résumé | `resume/resume.html`, then `npm run resume` (step 4) | update Selected Projects | update header, experience bullets |
| Vocabulary | `CONTEXT.md` | add the example under Case study or Internal work | new Internal work: add it there |
| README | `README.md` "Where things live" | update if a path or script changes | same |

Done when: every row of the change is edited or checked, and `rg -i '<old name or fact>' --glob '!node_modules' --glob '!dist'` returns only intended hits.

## 4. Regenerate the résumé

`resume/resume.html` follows site.ts's English copy: it may be terser, never contradicting it. Selected Projects lists every project on the site, phone apps and **the site itself** included (gsanchez.me, the last of `work.projects`, linking the public mirror); never drop an entry to make the page fit. If `npm run resume` reports overflow, tighten wording or spacing instead. It is public (the repo is mirrored): no phone number, and the only email is `hello@gsanchez.me`.

```
npm run resume    # prints to public/gerardo-sanchez-resume.pdf; CHROME=... to override Playwright's Chromium
```

The script fails if the content overflows one Letter page; trim copy until it passes.

Done when: `npm run resume` succeeds and step 5's PDF checks pass.

## 5. Verify

- [ ] `npx astro check` reports 0 errors.
- [ ] `npm run build` passes.
- [ ] `/en/` and `/es/` both render the change (`npm run dev`, or `npm run preview` after the build); every touched demo opens in both locales.
- [ ] Every new or renamed URL appears in `/sitemap.xml`; removed ones are gone.
- [ ] Résumé: `pdfinfo public/gerardo-sanchez-resume.pdf` shows `Pages: 1` and the right title; `pdftotext public/gerardo-sanchez-resume.pdf - | grep -niE 'gmail|phone|\+52'` prints nothing; the text matches site.ts.
- [ ] Screenshots: page 1 of the PDF (`pdftoppm -png -r 110 -f 1 -l 1 public/gerardo-sanchez-resume.pdf /tmp/resume`) and the changed sections in both locales, looked at, attached to the PR.

Done when: every box is ticked, with the output in the PR body.

## 6. After merge

CI publishes the public mirror (PlayingArc/gsanchez.me) from `main` once the checks pass (`publish-mirror` in `.github/workflows/checks.yml`). So everything merged is public, commit messages included: keep employers' confidential details out of both.

Done when: the `publish-mirror` job on `main` is green.
