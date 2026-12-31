# Evidence and challenge pages

Lets visitors browse the evidence, read one record with its pictures and sources, and weigh the challenges made against it.

## 1. Receives

| Input | Kind | From |
| :-- | :-- | :-- |
| The slug in the page address | `snapshot` | Browser address bar |
| The `timeline_era`, `timeline_period`, `gospel_category`, `map_location` and `category` filters in the page address | `snapshot` | Browser address bar |
| The `evidence-list-data` block | `snapshot` | Publishing |
| Evidence and challenge fields such as `primary_verse`, `description`, `mla_sources` and `identifiers` | `service` | Public data access |
| The common and technical names of the published manuscripts | `service` | Public data access |
| Response fields such as `slug`, `response_title`, `response_author`, `response_date` and `created_at` of one challenge | `service` | Public data access |
| The `eras` of the evidence site map | `service` | Public data access |
| Filter chips and the "more" button of a site map branch | `user action` | Visitor |

## 2. Exposes

| Name | Kind | Used by |
| :-- | :-- | :-- |
| `frontend/assets/js/evidence-list.js`, `frontend/assets/js/evidence-detail.js`, `frontend/assets/js/evidence-site-map.js` | `export` | Evidence records |
| `frontend/assets/js/debate.js`, `frontend/assets/js/challenge-detail.js` | `export` | Debate and historiography records |
| `buildChallengePictureHTML`, `renderPictures` | `export` | Evidence and challenge pages |

## 3. Uses

| Name | Kind | Owner |
| :-- | :-- | :-- |
| `renderAiLine`, `aiAttribute` | `export` | AI highlight |
| `ERA_LABELS` | `export` | Public text helpers |
| `identifierHref` | `export` | Public text helpers |
| `getEvidence`, `getEvidenceCategories`, `getEvidenceSiteMap`, `getEvidenceBySlug`, `getManuscripts`, `getPopularChallenges`, `getAcademicChallenges`, `getChallengeBySlug`, `getAcademicChallengeBySlug`, `getResponses`, `readEmbeddedData` | `export` | Public data access |
| `getParams`, `pushState`, `getSegment` | `export` | Public routing |
| `html`, `raw`, `renderBadge`, `showToast`, `delegate`, `requireNode`, `safeHref` | `export` | Public DOM helpers |
| `setSEO` | `export` | Site chrome scripts |
| `createPagedList`, `sliceRows` | `export` | Site chrome scripts |
| `formatDate`, `formatVerse`, `formatItemsLoaded`, `formatMlaCitation`, `renderRichText`, `getIdentifierLabel`, `isManuscriptIdentifier`, `manuscriptEntryHref`, `EXTERNAL_LINK_ICON`, `bodyFromRecord`, `hydrateRichTextVideos`, `extractRichTextFigures`, `renderRichTextFigure`, `richTextPlainText`, `renderExcerpt` | `export` | Public text helpers |
| `numberFigures`, `applyFigureOrientation`, `figureTagSize`, `figureCaptionHTML` | `export` | Public figures |
| `esvPassageUrl` | `export` | Public text helpers |
| `initFilterPanel` | `export` | Public search page |
| `renderFootnoteSection` | `export` | Public text helpers |

## 4. Cross-module behaviour

Guide test: `api/tests/guide-evidence-and-challenge-pages.test.js` covers rows 1 to 8 and 11 by text scan. `frontend/tests/evidence-detail.test.js` covers the behaviour of rows 9 and 11, and `api/tests/evidence-route.test.js` the route of row 10.

| # | Must hold | Other side | Breaks silently if violated |
| :-- | :-- | :-- | :-- |
| 1 | Each page that loads a script of this module has every element id that the script looks up | Evidence records, Debate and historiography records | A part of the page stays empty or hidden, with at most a console warning |
| 2 | Each detail link that this module builds starts with the `urlPattern` of a content type | Configuration | A list row or a link leads to the 404 page |
| 3 | Each detail script reads the slug from the path segment that follows its `urlPattern` | Configuration | Every detail page reports that the item is missing |
| 4 | The `evidence-list-data` block carries `slug`, `title`, `primary_verse` and `thumbnail_path` under the id that `readEmbeddedData` reads | Publishing | The first paint of the evidence list is empty or shows untitled rows |
| 5 | Each challenge list page sets `data-type` on `main-content` to `popular` or `academic` | Debate and historiography records | The academic page lists the popular challenges |
| 6 | A manuscript item in the identifiers panel (`buildIdentifierItem` in `frontend/assets/js/evidence-detail.js`) links same-tab to its entry anchor on the Manuscripts page through `manuscriptEntryHref`, with the common-or-technical name as label, and a draft manuscript is unlinked, exactly as `frontend/assets/js/utils/rich-text.js` renders the badge. Other identifiers are unchanged | Resource records, Public text helpers | The panel and the badge send the reader to different places |
| 7 | The evidence detail page shows its primary picture and extracted figures in the standard figure box, the primary picture eager with `fetchpriority="high"` and the rest lazy, each with alt, caption and credit in their own places. The primary picture links to its stored main copy, which a reader can save, because the tag shows a smaller AVIF. The challenge detail page shows the dedicated picture through `buildChallengePictureHTML` with the registered width and height on the tag, lazy loading, and caption then credit. Evidence list rows show the registry thumbnail derivative in the `.evidence-row__thumb-img` box with `alt=""`, and the `.evidence-row__thumb-placeholder` box where none is set | Evidence records, Debate and historiography records, Public figures, Public components | The primary picture paints late, the challenge page shifts as its picture loads, or a list row shows a broken-image glyph |
| 8 | The verse in an evidence list row is a link built by `esvPassageUrl`, outside the stretched title link, so the whole row opens the record and the verse opens esv.org | Public text helpers, Public components | A link sits inside another link, or the verse is not linked |
| 9 | On an evidence page marked `data-prerendered`, `frontend/assets/js/evidence-detail.js` shows no skeleton, keeps the text through a failed read (an error toast only) and replaces each element's content when it draws, so nothing shows twice. A record that is gone still shows the error state | Publishing (row 14) | The text that crawlers read flickers away, or shows twice |
| 10 | A category chip of the evidence list page shows only when `getEvidenceCategories` returns its category, or its filter is active. The route names the categories of published records only. A failed read leaves every chip | Evidence records | A chip finds nothing, or a category with records has no chip |
| 11 | The record line of the evidence page shows the `purl` of the API and never builds it. It stays hidden if `purl` is absent | Evidence records | The page cites an address that the API and the redirect do not share, or shows an empty link |
