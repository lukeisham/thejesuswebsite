# Public data access

The one client for public data: API reads, the page-view record, site settings, background refresh and browser storage. A failed request never stops a page from drawing.

## 1. Receives

| Input | Kind | From |
| :-- | :-- | :-- |
| The visitor session id saved under `_ajs_session_id` | `snapshot` | Browser session storage |
| The `about-dates.json` file written by the deploy stamp script | `snapshot` | Public page shell |

## 2. Exposes

| Name | Kind | Used by |
| :-- | :-- | :-- |
| `getEvidence`, `getEvidenceBySlug`, `getPopularChallenges`, `getAcademicChallenges`, `getChallengeBySlug`, `getAcademicChallengeBySlug` | `export` | Evidence and challenge pages |
| `getEssays`, `getEssayBySlug`, `getResponses`, `getResponseBySlug` | `export` | Essay and response pages |
| `getHistoriography`, `getHistoriographyBySlug` | `export` | Historiography pages |
| `getNewsArticles`, `getNewsArticleBySlug`, `getBlogPosts`, `getBlogPostBySlug` | `export` | News and blog pages |
| `getResources` | `export` | About and resources pages |
| `getWikipediaArticles` | `export` | Wikipedia list |
| `search` | `export` | Public search page |
| `getTimeline` | `export` | Timeline |
| `getMaps`, `getMapByKey` | `export` | Maps |
| `getArbor` | `export` | Arbor |
| `getEsvPassage` | `export` | ESV verses |
| `getSiteSettings`, `recordPageView` | `export` | Site chrome scripts |
| `getAboutDates` | `export` | About and resources pages |
| `readEmbeddedData` | `export` | Arbor, Evidence and challenge pages, Maps, Timeline |
| `revalidateInBackground` | `export` | Arbor, Maps, Timeline |
| `get`, `set` | `export` | Site chrome scripts |

## 3. Uses

None.

## 4. Cross-module behaviour

Guide test: `api/tests/guide-public-data-access.test.js` covers rows 1 and 2 by text scan.

| # | Must hold | Other side | Breaks silently if violated |
| :-- | :-- | :-- | :-- |
| 1 | `frontend/assets/js/api.js` is the only frontend file that calls fetch() for data | Every public page script (JS-5) | A request skips the shared error result, so a failed call looks like empty data |
| 2 | The helpers in `frontend/assets/js/api.js` return a result with `data` and `error` and never throw (D-017) | Every public page script | A failed request throws in a page script that does not catch it, and the page stops drawing |
