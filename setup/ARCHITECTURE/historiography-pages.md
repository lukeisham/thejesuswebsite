# Historiography pages

Lets visitors find an article about how Jesus has been studied, and read it with its notes and sources.

## 1. Receives

| Input | Kind | From |
| :-- | :-- | :-- |
| The slug in the page address | `snapshot` | Browser address bar |
| Article fields such as `title`, `body`, `abstract`, `keywords`, `footnotes` and `bibliography` | `service` | Public data access |
| The list saved under `historiography_list_items` and `historiography_list_scroll`, read only on a Back or Forward visit; a new visit fetches it again | `snapshot` | Browser session storage |
| Scrolling to `scroll-sentinel` and the `retry-load` button | `user action` | Visitor |

## 2. Exposes

| Name | Kind | Used by |
| :-- | :-- | :-- |
| `frontend/assets/js/historiography-list.js`, `frontend/assets/js/historiography-detail.js` | `export` | Debate and historiography records |

## 3. Uses

| Name | Kind | Owner |
| :-- | :-- | :-- |
| `showDoi` | `export` | Public text helpers |
| `getHistoriography`, `getHistoriographyBySlug` | `export` | Public data access |
| `getSegment`, `isBackForwardVisit` | `export` | Public routing |
| `html`, `raw`, `renderBadge`, `renderCard`, `showToast`, `delegate`, `requireNode` | `export` | Public DOM helpers |
| `setSEO` | `export` | Site chrome scripts |
| `loadWholeListOnPrint` | `export` | Site chrome scripts |
| `formatDate`, `renderRichText`, `footnoteListHTML`, `formatMlaCitation`, `bodyFromRecord`, `collectRichTextFootnotes`, `hydrateRichTextVideos` | `export` | Public text helpers |
| `numberFigures` | `export` | Public figures |
| `linkVerseReferences` | `export` | Public text helpers |
| `escapeHTML` | `export` | Public DOM helpers |

## 4. Cross-module behaviour

Guide test: `api/tests/guide-historiography-pages.test.js` covers rows 1 to 4 by text scan.

| # | Must hold | Other side | Breaks silently if violated |
| :-- | :-- | :-- | :-- |
| 1 | Each page that loads a script of this module has every element id that the script looks up | Debate and historiography records | A part of the page stays empty or hidden, with at most a console warning |
| 2 | Each detail link that this module builds starts with the `urlPattern` of a content type | Configuration | A list card leads to the 404 page |
| 3 | The detail script reads the slug from the path segment that follows its `urlPattern` | Configuration | Every article page reports that the article is missing |
| 4 | Historiography list cards pass the registry thumbnail derivative to `renderCard` as `thumbnail`, which renders the `.card-thumbnail` box with empty alt and lazy loading, and the `.card-thumbnail--empty` placeholder where no thumbnail is set, so cards keep one layout with or without a picture | Public components, Debate and historiography records, Public DOM helpers | A card shifts layout between rows, or a broken-image glyph shows |
