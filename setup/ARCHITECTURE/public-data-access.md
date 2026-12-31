# Public data access

Public pages reach the server in one way, so that a failed request never stops a page from drawing.

## 1. Receives

| Input | Kind | From |
| :-- | :-- | :-- |
| The visitor session id saved under `_ajs_session_id` | `snapshot` | Browser session storage |
| The `about-dates.json` file written by the deploy stamp script | `snapshot` | Public page shell |

## 2. Exposes

| Name | Kind | Used by |
| :-- | :-- | :-- |
| `getEvidence`, `getEvidenceCategories`, `getEvidenceSiteMap`, `getEvidenceBySlug`, `getPopularChallenges`, `getAcademicChallenges`, `getChallengeBySlug`, `getAcademicChallengeBySlug` | `export` | Evidence and challenge pages |
| `getEssays`, `getEssayBySlug`, `getResponses`, `getResponseBySlug` | `export` | Essay and response pages, Evidence and challenge pages |
| `getHistoriography`, `getHistoriographyBySlug` | `export` | Historiography pages |
| `getNewsArticles`, `getNewsArticleBySlug`, `getBlogPosts`, `getBlogPostBySlug` | `export` | News and blog pages |
| `getCollections`, `getCollectionBySlug` | `export` | Collections |
| `getSites`, `getSiteBySlug` | `export` | Archaeological sites |
| `getWitnessBySlug`, `getApologeticBySlug`, `getWorldEventBySlug`, `getWitnessText` | `export` | Document records |
| `getResources` | `export` | About and resources pages, Collections |
| `getMapLabels` | `export` | Map labels |
| `getManuscripts` | `export` | Evidence and challenge pages, Resource records |
| `getWikipediaArticles` | `export` | Wikipedia list |
| `search` | `export` | Public search page |
| `getTimelineNodes` | `export` | Timeline |
| `getMaps`, `getMapByKey` | `export` | Maps |
| `getArbor` | `export` | Arbor |
| `getMmddSubfields`, `getMmddDiagram`, `getMmddRecord` | `export` | MMDD viewer |
| `getEsvPassage` | `export` | ESV verses |
| `probeEsvOrigin` | `export` | ESV verses |
| `getSiteSettings`, `recordPageView`, `recordWebVitals` | `export` | Site chrome scripts |
| `getAboutDates` | `export` | About and resources pages |
| `getDiagram` | `export` | Diagram pictures |
| `readEmbeddedData` | `export` | Arbor, Evidence and challenge pages, Maps, Timeline |
| `revalidateInBackground` | `export` | Arbor, Maps, Timeline |
| `get`, `set` | `export` | Site chrome scripts |

## 3. Uses

| Name | Kind | Owner |
| :-- | :-- | :-- |
| `noteFailedRequest` | `export` | Public DOM helpers |
| `GET /evidence`, `GET /evidence/categories`, `GET /evidence/site-map`, `GET /evidence/:slug` | `route` | Evidence records |
| `GET /essays`, `GET /essays/:slug` | `route` | Essay records |
| `GET /popular-challenges`, `GET /popular-challenges/:slug`, `GET /academic-challenges`, `GET /academic-challenges/:slug`, `GET /responses`, `GET /responses/:slug`, `GET /historiography`, `GET /historiography/:slug` | `route` | Debate and historiography records |
| `GET /blog-posts`, `GET /blog-posts/:slug`, `GET /news-articles`, `GET /news-articles/:slug` | `route` | News and blog records |
| `GET /collections`, `GET /collections/:slug` | `route` | Collections |
| `GET /diagrams/:slug` | `route` | Diagram pictures |
| `GET /sites`, `GET /sites/:slug` | `route` | Archaeological sites |
| `GET /mmdd`, `GET /mmdd/record/:slug`, `GET /mmdd/:subfield` | `route` | MMDD |
| `GET /witnesses/:slug`, `GET /apologetics/:slug`, `GET /world-events/:slug`, `GET /witnesses/:slug/texts/:kind` | `route` | Document records |
| `GET /resources`, `GET /manuscripts` | `route` | Resource records |
| `GET /map-labels` | `route` | Map labels |
| `GET /timeline/nodes` | `route` | Timeline |
| `GET /maps`, `GET /maps/:map_key` | `route` | Maps |
| `GET /arbor` | `route` | Arbor |
| `GET /search` | `route` | Search |
| `GET /esv/passage` | `route` | ESV verses |
| `POST /analytics`, `POST /analytics/web-vitals` | `route` | Analytics |
| `GET /site-settings` | `route` | Site settings |
| `GET /wikipedia` | `route` | Wikipedia list |

## 4. Cross-module behaviour

Guide test: `api/tests/guide-public-data-access.test.js` covers rows 1 to 3 by text scan.

| # | Must hold | Other side | Breaks silently if violated |
| :-- | :-- | :-- | :-- |
| 1 | `frontend/assets/js/api.js` is the only frontend file that calls fetch() for data | Every public page script (JS-5) | A request skips the shared error result, so a failed call looks like empty data |
| 2 | The helpers in `frontend/assets/js/api.js` return a result with `data` and `error` and never throw (D-017) | Every public page script | A failed request throws in a page script that does not catch it, and the page stops drawing |
| 3 | `getCollections`, `getPopularChallenges`, `getAcademicChallenges`, `getResponses`, `getSites` and `getResources` fetch every page of their list, because a call without `page` stops at `MAX_PAGE_LIMIT` rows | Database access, and each page script that shows or counts a whole list | The page shows the first 100 rows as the whole list, with no error |
