# Architecture reference

Agents find the guide that covers their work, and each guide keeps one shape, so that
rules stay easy to trust.

`Website_guide.md` is the entry point.

---

## 1. The gate

A behaviour row may live in this directory only if it passes **both** tests. The Receives,
Exposes and Uses tables are complete lists, so the gate does not filter them.

1. **Load-bearing** — violating it breaks something, and the break is *silent*.
   No test fails, no error appears; the site is just quietly wrong. If breaking
   the rule produces a red test or a stack trace, the codebase already defends
   itself and the sentence is redundant.
2. **Cross-file** — no single file can tell you it. If one file answers the
   question, that file is the documentation; link to it instead.

Everything that passes is a *constraint on future edits*. Everything that fails
is either code's job or trivia. When in doubt, cut it.

## 2. The ban list

These rot fastest and are the reason docs stop being believed. None of them
belong here, ever:

| Banned | Why | Where it lives instead |
|---|---|---|
| Counts and tallies (88 codes, 25 signals, 254 articles) | Wrong the next time someone adds one | Read the file |
| Pixel values, colours, font sizes | Style guide owns these | `setup/STYLE_GUIDE/` |
| Code snippets over ~3 lines | Becomes a second copy that silently diverges | The source file |
| Byte sizes, disk footprints, memory budgets | Change with every dependency bump | Measure it |
| Version numbers, dependency lists | `package.json` is the truth | `package.json` |
| Dated narratives, changelogs, "we used to X, now Y" | This is an audit log, not architecture | Git history |
| Migration history between internal versions | Same — the current shape is all that matters | Git history |
| Status reports ("Plan 9 approved", "57 tests passing") | True for a week | The plan, the test run |
| Full file listings / directory dumps | `ls` is faster and never lies | The filesystem |

**The tell:** if a sentence would still be *interesting* in a retrospective but
would not *change what you write today*, it is history. Delete it.

## 3. File templates

CORE-3 in `setup/Vibe_coding_rules.md` sets the parts and their columns. MOD-7 moves each old
guide to its template, one easiest change at a time.

| Guide | Template | Which files |
| :-- | :-- | :-- |
| Module | Section 3.1 | The `guide` of a module in `modules.json` |
| App | Section 3.2 | `Website_guide.md` |
| Topic | Section 3.3 | A `topic_guides` entry that governs no single module |

### 3.1 Module guide

```markdown
# <Module>

<Intent: 40 words or fewer (CORE-6).>

## 1. Receives

| Input | Kind | From |
| :-- | :-- | :-- |

## 2. Exposes

| Name | Kind | Used by |
| :-- | :-- | :-- |

## 3. Uses

| Name | Kind | Owner |
| :-- | :-- | :-- |

## 4. Cross-module behaviour

| # | Must hold | Other side | Breaks silently if violated |
| :-- | :-- | :-- | :-- |
```

Guide tests: `api/tests/guide-modules.test.js` (parts 1 to 3, intent, shape, layers and cycles) and
`api/tests/guide-<guide-name>.test.js` (behaviour rows).

### 3.2 App guide

```markdown
# <App>

<Intent: 50 words or fewer (CORE-6).>

## 1. Receives

| Input | Kind | From |
| :-- | :-- | :-- |

## 2. Exposes

| Name | Kind | Used by |
| :-- | :-- | :-- |

## 3. Uses

| Name | Kind | Owner |
| :-- | :-- | :-- |

## 4. Cross-app behaviour

| # | Must hold | Outside party | Breaks silently if violated |
| :-- | :-- | :-- | :-- |

## 5. Layers

| Layer | Name | Job |
| :-- | :-- | :-- |

## 6. App laws

| # | Must hold | Applies to | Breaks silently if violated |
| :-- | :-- | :-- | :-- |
```

### 3.3 Topic guide

```markdown
# <Topic>

<Intent: 40 words or fewer (CORE-6).>

**Source of truth:** `path/to/file` — wins any disagreement with this doc.
**Spans:** `fileA`, `fileB` — change one, check the others.

## 1. Invariants

| Must hold | Why | Breaks silently if violated |
| :-- | :-- | :-- |

## 2. Shape

## 3. Extending it

## 4. Not documented here
```

An Invariants row, like a behaviour row, belongs here only if no single file states it. Anything
a single file can state moves to that file as a comment (CORE-2).

The **Breaks silently if violated** column is the gate made into a form field. If you cannot fill
it in, the row fails test 1: cut the row.

---

## 4. Keeping it true

Periodic review does not keep a doc true, because reviews get skipped. Tie each
update to the edit that invalidates it.

### 4.1 The checker

Run it whenever you touch documented code:

```bash
node setup/scripts/check-architecture-docs.js
```

- Verifies every repo path mentioned in these docs still exists. Moved and
  renamed files are the single most common form of decay, and this catches all
  of them.
- With `--touched`, reads your uncommitted changes and prints which docs claim
  something about the files you just edited — your re-read list.

It cannot verify that a *claim* is true. It verifies only that the anchors resolve.

### 4.2 The workflow hook

CORE-5 in `setup/Vibe_coding_rules.md` requires each
guide to match the files you edit. Run `node setup/scripts/check-architecture-docs.js --touched`
before you call work finished, and update or delete anything it flags as stale. That is the
enforcement point — not a calendar reminder.

### 4.3 Guide drift

Run the drift checks of the module guides (TEST-10):

```bash
node setup/scripts/guide-drift.js
```

Review each CHANGED guide, then run the same command with `--accept`.

### 4.4 Deletion is maintenance

A row you can no longer justify gets deleted,
not marked deprecated or moved to a history section. There is no archive here;
git already is one.

> **Not in CI.** These docs and the checker are `.gitignore` exceptions, so
> they are on GitHub and the VPS. No CI job runs the checker. Section 4.2 is
> the only enforcement point.

---

## 5. Files

| File | Covers |
|---|---|
| [`modules.json`](modules.json) | Each module, its files and its guides (MOD-6) |
| [`Website_guide.md`](Website_guide.md) | Entry point — what crosses the edge of the website, the rules shared with outside parties, the layers and the app laws |
| [`publishing-pipeline.md`](publishing-pipeline.md) | Draft to publish across modules, and the steps to add a content entity |
| [`deployment.md`](deployment.md) | Local to GitHub to VPS, the deploy order, the webhook restart, the nginx symlink |
| [`dependencies.md`](dependencies.md) | Finding, logging and closing dependency updates; how the lock files and `deploy.sh` keep the server in step |
| [`github-settings.md`](github-settings.md) | The repository's protections on GitHub: the `main` ruleset, allowed actions, the workflow token, secrets, scanning and reporting |
| [`performance-and-caching.md`](performance-and-caching.md) | Cache lifetimes by file type, edge cache, lazy loading and the first-paint snapshot |
| [`accessibility.md`](accessibility.md) | Heading order, skip link, focus, keyboard controls on the visuals, toasts |
| [`image-display.md`](image-display.md) | Figures vs thumbnails — the two image patterns, figure numbering, lazy loading |
| [`esv-api.md`](esv-api.md) | ESV verse proxy and the `data-esv-ref` client contract |
| [`analytics.md`](analytics.md) | Page-view analytics: what the browser sends, what the server derives, the public write route and the admin reads |
| [`journal-article-fields.md`](journal-article-fields.md) | Abstract, response strength and footnotes: columns and the `[fn:N]` marker |
| [`timeline.md`](timeline.md) | Timeline: offsets and geometry shared by the editor and the public page, era band, zoom stacks, labels, snapshot |
| [`arbor.md`](arbor.md) | Arbor: the edge route shared by the editor and the public page |
| [`maps.md`](maps.md) | Maps: pins shared by the editor and the public page, the feature data behind the map images, and the first-paint snapshot |
| [`visual-placement.md`](visual-placement.md) | Placement rules shared by the public pages and the admin editors: dot spacing, labels, offsets, edge routes, zoom stacks, and the editor bridges |
| [`configuration.md`](configuration.md) | The environment file, the production start checks, the content-page list and the one database connection |
| [`database-access.md`](database-access.md) | Shared query helpers for models: whitelisted writes, unique slugs, paging, child and link rows |
| [`public-routing.md`](public-routing.md) | Page address reading, and the sidebar and mobile menu class contract with the stylesheets |
| [`public-figures.md`](public-figures.md) | Figure numbering and the `[figure]` shortcode grammar shared with the admin parser |
| [`admin-api-client.md`](admin-api-client.md) | The one admin API client and session check, and the rule that only it calls `fetch()` |
| [`admin-ranking.md`](admin-ranking.md) | Drag and keyboard reordering of admin lists, and the sort order it saves |
| [`sign-in.md`](sign-in.md) | Passkey sign-in and enrolment, the session routes, the sign-in pages and the local dev login |
| [`credentials.md`](credentials.md) | The passkey list the admin manages, and the 64-credential login limit that cleanup keeps |
| [`uploads-and-images.md`](uploads-and-images.md) | Admin image uploads, the image-only rule, and the copies and paths the pages use |
| [`sources.md`](sources.md) | The shared bibliography list, its admin panel and the `[mla:N]` marker |
| [`site-settings.md`](site-settings.md) | Site name, description and sharing image, and the admin settings page |
| [`collections.md`](collections.md) | Named groups of evidence, their admin page and publish state |
| [`admin-editor-parts.md`](admin-editor-parts.md) | Shared admin editor helpers, and the admin copies of the escape rule and the slug pattern |
| [`public-dom-helpers.md`](public-dom-helpers.md) | Shared page helpers: the one escaper, safe links, templates, delegation, toasts |
| [`public-data-access.md`](public-data-access.md) | The one public data client, its error result, and browser storage |
| [`public-design-tokens.md`](public-design-tokens.md) | The public design values in `variables.css`, the skip link and the reduced-motion class |
| [`public-components.md`](public-components.md) | Public component styles, and the class names the toast, cookie banner and sidebar scripts apply |
| [`public-page-shell.md`](public-page-shell.md) | Hand-written public pages (home, 404, about, donation) and the about-dates stamp script |
| [`site-chrome-scripts.md`](site-chrome-scripts.md) | Scripts every public page loads: sidebar wiring, footer, cookie banner, SEO tags, site-name patch |
| [`server-core.md`](server-core.md) | Shared API pieces: the sign-in gate, rate limiter, error registry and responses, request checks, safe file access |
| [`admin-shell.md`](admin-shell.md) | Admin page frame, the shared admin helper, and the canvas zoom for diagram editors |
| [`admin-components.md`](admin-components.md) | The admin toast bridge and the shared admin component styles |
| [`public-text-helpers.md`](public-text-helpers.md) | Stored text to page text: markdown, excerpts, citations, footnotes, dates, verse references |
| [`public-search-page.md`](public-search-page.md) | The search page script, its result types and the filter panel |
| [`news-and-blog-pages.md`](news-and-blog-pages.md) | The news and blog front page, lists and article pages |
| [`essay-and-response-pages.md`](essay-and-response-pages.md) | The essay and response lists and article pages |
| [`evidence-and-challenge-pages.md`](evidence-and-challenge-pages.md) | The evidence and challenge lists and detail pages, and the evidence first-paint data |
| [`historiography-pages.md`](historiography-pages.md) | The historiography list and article pages |
| [`about-and-resources-pages.md`](about-and-resources-pages.md) | The about page dates, the resource list pages and the list keys they share with the admin |
| [`evidence-records.md`](evidence-records.md) | Evidence storage, routes and admin editors, and the eras, categories and filters the pages share |
| [`essay-records.md`](essay-records.md) | Essay storage, routes and admin editors, and the limits shared by long articles |
| [`debate-and-historiography-records.md`](debate-and-historiography-records.md) | Challenge, response and historiography storage, routes and admin editors |
| [`news-and-blog-records.md`](news-and-blog-records.md) | News and blog storage, routes and admin editors, and the columns the public lists read |
| [`resource-records.md`](resource-records.md) | Resource list and identifier storage, routes and admin pages |
| [`security.md`](security.md) | Page policy shared by nginx and the API, inline-script limit, admin session and cookie, public agent endpoint limits, canonical origin |
| [`api-routes.md`](api-routes.md) | Route rules: models own all SQL, writes require auth, reads name their columns |
| [`error-notification.md`](error-notification.md) | Route error codes, the not-found code contract, and how pages show failures |
| [`wikipedia-ranking-pipeline.md`](wikipedia-ranking-pipeline.md) | Scoring pipeline, deploy-time import, vector sidecar and store sync |
| [`wikipedia-quality-grid.md`](wikipedia-quality-grid.md) | Signal grid, score panel, tooltip and copy button on the Wikipedia list |
| [`publishing.md`](publishing.md) | Publish and unpublish, static pages, the sitemap and the first-paint snapshots |
| [`search.md`](search.md) | The search route, the search indexes it reads and the shared filter and result styles |
| [`content-index.md`](content-index.md) | The all-content list on the admin dashboard |
| [`mcp-server.md`](mcp-server.md) | The read-only tools for AI agents and the files that announce them |
| [`api-wiring.md`](api-wiring.md) | Route mounting, the guards in front of every request and the health route |
| [`database.md`](database.md) | The schema, the migrations and how a new database is built |

Adding a module: new file on template 3.1, new entry in `modules.json`, new row here. Never a new
section in `Website_guide.md`.
