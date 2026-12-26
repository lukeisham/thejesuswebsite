# Essay and response pages

Lets visitors read the contextual essays and the responses to challenges, with their notes and sources.

## 1. Receives

| Input | Kind | From |
| :-- | :-- | :-- |
| The slug in the page address | `snapshot` | Browser address bar |
| Article fields such as `title`, `body`, `abstract`, `footnotes` and `bibliography` | `service` | Public data access |
| The `strength`, `challenge_title`, `challenge_slug` and `challenge_type` of a response | `service` | Public data access |
| Lists saved under `essays_list_items` and `responses_list_items`, and scroll positions under `essays_list_scroll` and `responses_list_scroll`. Each saved list is read only on a Back or Forward visit; a new visit fetches the list again | `snapshot` | Browser session storage |
| Scrolling to `scroll-sentinel` and the `retry-load` button | `user action` | Visitor |

## 2. Exposes

| Name | Kind | Used by |
| :-- | :-- | :-- |
| `frontend/assets/js/essays-list.js`, `frontend/assets/js/essay-detail.js`, `frontend/assets/js/responses-list.js`, `frontend/assets/js/response-detail.js` | `export` | Essay records, Debate and historiography records |

## 3. Uses

| Name | Kind | Owner |
| :-- | :-- | :-- |
| `showDoi` | `export` | Public text helpers |
| `renderAiDeclaration` | `export` | Public DOM helpers |
| `getEssays`, `getEssayBySlug`, `getResponses`, `getResponseBySlug` | `export` | Public data access |
| `getSegment`, `isBackForwardVisit` | `export` | Public routing |
| `html`, `raw`, `renderBadge`, `renderCard`, `showToast`, `delegate`, `requireNode` | `export` | Public DOM helpers |
| `setSEO` | `export` | Site chrome scripts |
| `loadWholeListOnPrint` | `export` | Site chrome scripts |
| `formatDate`, `renderRichText`, `footnoteListHTML`, `formatMlaCitation`, `renderCreatedEditedLine`, `bodyFromRecord`, `collectRichTextFootnotes`, `hydrateRichTextVideos` | `export` | Public text helpers |
| `numberFigures` | `export` | Public figures |
| `linkVerseReferences` | `export` | Public text helpers |
| `escapeHTML` | `export` | Public DOM helpers |

## 4. Cross-module behaviour

Guide test: `api/tests/guide-essay-and-response-pages.test.js` covers rows 1 to 4 by text scan.

| # | Must hold | Other side | Breaks silently if violated |
| :-- | :-- | :-- | :-- |
| 1 | Each page that loads a script of this module has every element id that the script looks up | Essay records, Debate and historiography records | A part of the page stays empty or hidden, with at most a console warning |
| 2 | Each detail link that this module builds starts with the `urlPattern` of a content type | Configuration | A list row or a link leads to the 404 page |
| 3 | Each detail script reads the slug from the path segment that follows its `urlPattern` | Configuration | Every detail page reports that the item is missing |
| 4 | Essay and response list cards pass the registry thumbnail derivative to `renderCard` as `thumbnail`, which renders the `.card-thumbnail` box with empty alt and lazy loading, and the `.card-thumbnail--empty` placeholder where no thumbnail is set, so cards keep one layout with or without a picture | Public components, Essay records, Debate and historiography records, Public DOM helpers | A card shifts layout between rows, or a broken-image glyph shows |
