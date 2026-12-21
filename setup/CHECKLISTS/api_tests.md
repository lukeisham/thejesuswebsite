## Validation: Wikipedia Algorithm v2 — Scoring, Ranking & Export (Plan 6)

**Plan:** wikipedia-v2-06-scoring-ranking-export.md  
**Date:** 2026-07-28

### Manual checks

- [ ] **Contribution sum invariant** — Query 5 random articles from `wikipedia_article_signals`. For each, sum all 25 `contribution` values. Confirm the sum exactly matches the article's `net_score` in `wikipedia_articles`. No rounding, no truncation after summing — exact match.
- [ ] **Ranking order** — Fetch all 255 articles from the API (`GET /api/wikipedia`) and verify they are returned in order of descending `net_score`. Spot-check: rank 1 article should have the highest score; rank 128 should be roughly median; rank 255 should be lowest. Verify rank field equals position + 1.
- [ ] **Alphabetical tie-break** — Find two articles with the same `net_score` in the database. Verify they are sorted alphabetically by **raw title** (before comma→hyphen substitution). Example: if "Mary, mother of Jesus" and "Pool of Bethesda" both score 25, "Mary..." should come first alphabetically.
- [ ] **Deliverable file formats** — (a) Open `Wikipedia Articles.csv`: verify header row, three columns (title, url, ranking), comma→hyphen substitution in titles ("Mary - mother of Jesus" not "Mary, mother of Jesus"), %2C encoding in URLs, 255 data rows, ranks 1–255 in order. (b) Open `wiki-bulk-paste.txt`: same title/url/ranking content, tab/space-separated, 255 rows, comma→hyphen applied, %2C in URLs. (c) Open `Wikipedia Articles - Scoring Detail.csv`: 41 columns including ranking, title, net_score, raw_signals (verse_count, ref_count, etc.), and contribution/cap values; 255 data rows. (d) Open `scoring-export.json`: valid JSON, top-level keys `meta`, `articles`, `signal_dictionary`; `meta.article_count = 255`; `articles` array length 255; each article has exactly 25 contribution keys (no extra, no missing).
- [ ] **Import script output** — Run import script on test export; verify logs show "All 255 articles valid" (or test count), "Signals written: 6375" (255×25), no validation errors, exit code 0.
- [ ] **Signal key names** — Spot-check the `scoring-export.json` contribution keys and the `wikipedia_article_signals.signal_key` column. Verify all 25 are present (manuscripts, bible_verses, narrative_interp_split, commentaries, balanced_debate, ante_nicene, arch_site, jewish_context, ancient_historians, literary_analysis, primary_quotes, journals_books, maps_diagrams, wiki_quality, religious_art, gnostic_over_emphasis, confessional_balance, other_religion, jesus_seminar, ot_nt_criticism, mythicist, supernatural_criticism, referencing_quality, no_bible_verse, location_bonus) and none of the removed keys (historical_context, passion_criticism, niche_bonus, poor_referencing, no_references, gnostic_quoted) appear.
- [ ] **Multiplier truncation** — Inspect the `raw_signals` for articles with jesus_seminar_mult or mythicist_mult values (e.g., 0.5, 2). Manually compute the capped contribution after truncation (e.g., −6 × 0.5 = −3 truncated to −3; −9 × 0.5 = −4.5 truncated to −4). Verify the stored `contribution` matches the truncated value.
- [ ] **Live API response** — Query `https://thejesuswebsite.org/api/wikipedia` (production). Verify 255 articles, each with 25 signals, ranking 1–255, net_score field present, signals array structure correct (id, signal_key, contribution, cap).
- [ ] **Public list page** — Visit `https://thejesuswebsite.org/debate/wikipedia` on the live site. Verify ranked list renders in order, article 1 is at the top with highest score, scrolling shows rank progression, clicking an article opens its detail page with title, rank, score, and signal breakdown visible.
- [ ] **meta.ceiling resolution** — Confirm the decision recorded in the Notes section of the plan (whether it was corrected to 255, left at 250, or documented). If left at 250, search the codebase for code that consumes this field and verify it still works correctly with 255 articles present.

### Code-review checks

- [ ] **JS-1** — Signal key names, cap derivation logic, and contribution assembly are self-documenting; only "why" comments present. Variable names like `narrative_interp_split`, `religious_art`, `referencing_quality` are clear; no magic numbers in deriveCap rules (all capped values encoded as data, not hard-coded per signal).
- [ ] **JS-2** — Validation is exhaustive and all-or-nothing: unknown keys rejected, caps derived per article, contributions bounded, Σcontributions checked. No partial DB writes on validation failure (transaction rolls back on error).
- [ ] **SQL-1** — All DB writes use `db.prepare()` with named parameters (e.g., `@articleId`, `@key`, `@contribution`). No raw SQL strings concatenated with data.
- [ ] **SQL-2** — No article title, URL, or ranking is interpolated into SQL. All flow through `?` or `@` placeholders.
- [ ] **SR-1** — Import script remains one file with multiple exported helpers (deriveCap, validateContribution, validateArticle, slugFromTitle); matches existing pattern (same as generate-sitemap.js).
- [ ] **Σcontributions == net_score invariant** — Test fixture and all 57 tests respect this: articles with net_score 0 have all contributions 0; articles with net_score > 0 have contributions summing to that value. No test case violates the invariant.
- [ ] **25-key migration** — KNOWN_SIGNAL_KEYS is a Set of exactly 25 keys, not 28. Removed keys (historical_context, passion_criticism, niche_bonus, poor_referencing, no_references, gnostic_quoted) do not appear in the set. Added/renamed keys (literary_analysis, maps_diagrams, religious_art, gnostic_over_emphasis, referencing_quality) do appear. Test for set size = 25 is present.
- [ ] **Tier-based conditional caps** — narrative_interp_split, arch_site (location bonus), gnostic_over_emphasis, referencing_quality, literary_analysis, and supernatural_criticism (with category gates) correctly implement their multi-tier rules. Tests cover all tiers and boundary conditions.
- [ ] **Multiplier truncation in deriveCap** — jesus_seminar and mythicist use `Math.trunc()` immediately after multiplication. Tests include edge cases: −6 × 0.5 = −3, −9 × 0.5 = −4.
- [ ] **Rank assignment is deterministic** — Composite sort key (−net_score, raw_title) ensures same input always produces same rank order (no dependence on sort stability or row order).
- [ ] **No hardcoded 250** — Search the plan's code changes for "250" — should not appear as a hardcoded rank cap. Rank assignment is data-driven from article count.

---

## Validation: API-8 Bounded Responses — Shared Pagination

**Plan:** api-8-bounded-responses-pagination.md
**Date:** 2026-08-16

### Manual checks

- [ ] **Default response unchanged** — `curl` each of `evidence`, `blog-posts`, `historiography`, `responses`, `essays`, `wikipedia`, `academic-challenges`, `popular-challenges`, `collections`, `identifiers`, `resources?list_key=<real key>` with no query params against the local dev server. Every one returns a bare JSON array, exactly as before this plan.
- [ ] **Paginated response shape** — Re-run each of the same routes with `?page=1&limit=1`. Every one returns `{ items, total, page, limit, totalPages }` with `items.length <= 1` and `page === 1`.
- [ ] **Invalid `page` rejected** — `curl` at least one route with `?page=0` and with `?page=abc`. Both return HTTP 400 with `error.code === "E-INPUT-005"`.
- [ ] **`limit` clamps, doesn't error** — `curl` a route with `?page=1&limit=9999`. Response succeeds with `limit === 100` (clamped), not an error.
- [ ] **Wikipedia signals survive pagination** — `curl /api/wikipedia?page=1&limit=2`. Both returned articles still carry a populated `signals` array, not an empty one.
- [ ] **Collections total is per-collection, not per-join-row** — `curl /api/collections?page=1&limit=1` against a collection with more than one linked evidence item (or seed one). `total` still counts distinct collections, not evidence-collection link rows.
- [ ] **`resources` grouped-summary path untouched** — `curl /api/resources` with no `list_key` still returns the grouped `{list_key, count, resource_ids}` summary rows, unaffected by this plan.
- [ ] **`sources` (MLA bibliography) left unpaginated** — confirm `GET /api/sources` (admin, needs a signed-in session) still returns the full flat array with no `page`/`limit` support — this was a deliberate exclusion (see the plan's Notes).

### Code-review checks

- [ ] **API-8** — every touched route's `GET /` (or `GET /?list_key=`) now supports `LIMIT`-bounded pagination via the shared helper; none of the 11 endpoints can return an unbounded table dump when `page`/`limit` are supplied.
- [ ] **SR-4** — exactly one `paginate()` implementation exists, in `api/models/model-helpers.js`; no model reimplements the `LIMIT ? OFFSET ?` / `COUNT(*)` logic inline.
- [ ] **API-4** — routes still validate before calling the model: the `INVALID_NUMERIC_PARAM` catch branch maps the model's thrown error to a 400 without ever letting a malformed `page` reach SQL.
- [ ] **API-3** — the new invalid-`page` response goes through `sendValidationError()` with `ERRORS.INVALID_NUMERIC_PARAM`; no new raw `res.status(400)` was added.
- [ ] **SQL-1** — `paginate()` still calls `db.prepare()` internally; no raw string concatenation of `page`/`limit` into SQL text.
- [ ] **JS-2** — `limit` is clamped in the model layer (1–100) independent of route-level validation, so a route that forgot to validate still can't produce an unbounded query.
- [ ] **Backward compatibility** — for every touched model, calling `getAllPublished()` (or `getByListKey()`) with no `page`/`limit` returns the same flat array shape as before this plan; `list-route-contracts.test.js`'s existing bare-array assertions still pass unmodified.

---

## Validation: Data-Layer Query Hygiene
**Plan:** data-layer-query-hygiene.md
**Date:** 2026-08-16

### Manual checks
- [ ] `curl` an evidence/response/essay/historiography/blog-post `GET /:slug` detail page twice in a row and confirm identical response bodies (proving the statement cache doesn't return stale or wrong data on a second call)
- [ ] `GET /essays` and `GET /essays/admin` (and the equivalent for news-articles) return the same fields as before the `SELECT *` → named-columns swap — no column silently dropped
- [ ] `GET /essays/:id` (admin) still includes `two_column`, `doi`, `author_bio`

### Code-review checks
- [ ] SQL-1 — `getLinked()`, `getLinkedMlaSources()`, `getLinkedIdentifiers()` (junctions.js) and `getChildren()`/`deleteChildren()`/the insert (child-rows.js) all read from a module-scope cache Map on repeat calls with the same `(table, column...)` combination, not a fresh `db.prepare()` every time
- [ ] SQL-4 — the whitelist `assertWhitelisted()` calls still run before the cache is consulted; caching didn't bypass or weaken them
- [ ] SQL-9 — no `SELECT *` remains in `essay.model.js` or `news-article.model.js`
- [ ] Automated tests exist and pass: `api/tests/relations.test.js` (cache correctness), `api/tests/essay.model.test.js`, `api/tests/news-article.model.test.js` (named-column assertions)

## Validation: API route guide and guide tests
**Plan:** api-route-guide-tests.md
**Date:** 2026-10-22

### Manual checks
- [ ] `cd api && node --test tests/guide-api-routes.test.js` passes, and each of its three rows fails when you add a `SELECT *` to a model, a `.prepare(` to a route, or drop `requireAuth` from a write route (then revert).
- [ ] In the admin, open one evidence record and one academic challenge: every field that had a value still shows it.
- [ ] On the live site, `/evidence/` and one evidence detail page render their content with no console errors.

### Code-review checks
- [ ] SQL-9 — each new `ALL_COLUMNS` holds every column the old `SELECT *` returned (compare with `database/schema.sql`).
- [ ] API-5 — every entry in `PUBLIC_WRITES` has a reason that holds without the test.
- [ ] SQL-4 — the three `RUNTIME_TABLE_QUERIES` exceptions still take their table from a whitelist.
- [ ] CORE-6 / DOC-1 / DOC-2 — `setup/ARCHITECTURE/api-routes.md` and `setup/ARCHITECTURE/INDEX.md` open with a purpose of 40 words or fewer and number their headings.
- [ ] Touch rule + CORE-5 — `setup/ARCHITECTURE/INDEX.md`: purpose, numbered headings, file template numbered
- [ ] Touch rule + CORE-5 — `api/models/academic-challenges.model.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `api/models/analytics.model.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `api/models/arbor.model.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `api/models/collection.model.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `api/models/credential.model.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `api/models/evidence.model.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `api/models/historiography.model.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `api/models/identifiers.model.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `api/models/map.model.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `api/models/mla-source.model.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `api/models/popular-challenges.model.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `api/models/resource.model.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `api/models/site-settings.model.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `api/models/timeline.model.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `api/models/wikipedia.model.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `api/models/relations/junctions.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `api/services/page-generator.js`: comments give the why and the links, the guide matches the file
- [ ] TEST-10 — `api/tests/guide-api-routes.test.js`: fails with the rule, file, line and guide path; exceptions are named with a reason

## Validation: Timeline Lean Payload
**Plan:** timeline-lean-payload.md
**Date:** 2026-12-15

### Manual checks
- [ ] Curl `https://thejesuswebsite.org/api/timeline/nodes`: status 200, and no item holds a `description` key.
- [ ] Curl `https://thejesuswebsite.org/api/timeline`: items still hold `description` (D-126), so AI agents are not affected.
- [ ] The nodes response is smaller than the full response, and its `content-encoding` is gzip.
- [ ] A second nodes request with `If-None-Match` set to the first `etag` answers 304.
- [ ] Open `https://thejesuswebsite.org/evidence/timeline/life.html`: the dots draw, a hover shows the tooltip, a click opens the panel with its link. The network list shows `/timeline/nodes` and no `/timeline` alone.
- [ ] An era page and the all-eras page place each node where they did before (offsets still present in the live data).

### Code-review checks
- [ ] API-5 — `getTimelineNodes` filters published rows in the model; the route forwards only `timeline_era`.
- [ ] API-7 — `/nodes` is registered before `/:era`, with a comment that says why.
- [ ] API-3 / API-6 — the new handler uses `try/catch`, logs method and path, and answers with `sendError`.
- [ ] SQL-1 / SQL-9 — one prepared query, named columns, no `SELECT *`.
- [ ] TEST-7 — the route test proves the draft boundary on `/timeline/nodes`.
- [ ] MOD-3 — `getTimeline` is gone from `api.js` and from `public-data-access.md`.
- [ ] Touch rule + CORE-5 — `api/models/timeline.model.js`, `api/routes/timeline.js`, `api/tests/timeline.test.js`, `api/tests/timeline-route.test.js`, `frontend/assets/js/api.js`, `frontend/assets/js/timeline/timeline-data.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `setup/ARCHITECTURE/timeline.md`, `setup/ARCHITECTURE/public-data-access.md`: purpose statement in its cap, rows match the code
- [ ] CORE-4 — the new decision row is in `setup/Decisions_log.md` and no other row changed.
- [ ] TEST-10 — `api/tests/guide-timeline.test.js`: fails with the rule, file, line and guide path; each new check was proved to fail

## Validation: ESV verses as links only
**Plan:** esv-verse-links-only.md
**Date:** 2026-12-21

### Manual checks
- [ ] Each verse shows once, as a link that opens esv.org in a new tab
- [ ] Hover and Tab focus show the ESV text with (ESV); Escape closes it
- [ ] With the ESV key wrong or the network off, hover shows no tooltip and one error toast
- [ ] With the network off, a click opens no tab and shows the error toast
- [ ] With www.esv.org blocked, the toast appears and stays until dismissed
- [ ] The evidence list: the verse opens esv.org; the rest of the row opens the record
- [ ] On a phone, a tap opens esv.org

### Code-review checks
- [ ] MOD-8 — `ESV verses` is layer 1 and `main.js` imports both scripts
- [ ] CSS-2 — `verse-tooltip.css` uses tokens only
- [ ] JS-6 — passage text goes in by `textContent`; `resource_url` passes `safeHref`
- [ ] Touch rule + CORE-5 — `setup/Decisions_log.md`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `deploy/nginx-http.conf`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `api/middleware/security-headers.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `api/lib/error-codes.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `api/routes/resources.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `api/tests/resources.test.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `setup/ARCHITECTURE/esv-api.md`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `setup/ARCHITECTURE/Website_guide.md`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `setup/ARCHITECTURE/evidence-and-challenge-pages.md`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `setup/ARCHITECTURE/public-text-helpers.md`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `setup/ARCHITECTURE/site-chrome-scripts.md`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `setup/ARCHITECTURE/public-components.md`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `setup/ARCHITECTURE/INDEX.md`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `setup/ARCHITECTURE/modules.json`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `api/tests/guide-esv-api.test.js`: comments give the why and the links, the guide matches the file
- [ ] TEST-10 — `api/tests/guide-esv-api.test.js`: fails with the rule, file, line and guide path; exceptions are named with a reason
