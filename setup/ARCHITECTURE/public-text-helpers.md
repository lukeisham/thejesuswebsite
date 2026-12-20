# Public text helpers

Turns stored text into page text: markdown, figure shortcodes, excerpts, citations, footnotes, dates and verse references. Detail and list pages share these, so one record reads the same on every page.

## 1. Receives

| Input | Kind | From |
| :-- | :-- | :-- |
| `text` | `export` | Public detail, list and About pages in `frontend/assets/js/` |

## 2. Exposes

| Name | Kind | Used by |
| :-- | :-- | :-- |
| `renderMarkdown` | `export` | Evidence and challenge pages |
| `parseContentBody`, `EXTERNAL_LINK_ICON`, `getIdentifierLabel`, `isManuscriptIdentifier`, `manuscriptEntryHref` | `export` | Essay and response pages, Evidence and challenge pages, Historiography pages, News and blog pages |
| `footnoteListHTML` | `export` | Essay and response pages, Historiography pages |
| `formatMlaCitation` | `export` | Essay and response pages, Evidence and challenge pages, Historiography pages, News and blog pages |
| `renderCreatedEditedLine` | `export` | About and resources pages, Essay and response pages, News and blog pages, Collections |
| `formatDateShort` | `export` | News and blog pages |
| `renderExcerpt` | `export` | News and blog pages, Collections |
| `formatVerse`, `formatDate`, `formatItemsLoaded` | `export` | Arbor, Essay and response pages, Evidence and challenge pages, Historiography pages, News and blog pages, Timeline |

## 3. Uses

| Name | Kind | Owner |
| :-- | :-- | :-- |
| `escapeHTML`, `safeHref`, `html` | `export` | Public DOM helpers |
| `FIGURE_SHORTCODE_PATTERN`, `figureTagSize` | `export` | Public figures |

## 4. Cross-module behaviour

Guide test: `api/tests/guide-public-text-helpers.test.js` covers rows 1 and 2 by text scan.

| # | Must hold | Other side | Breaks silently if violated |
| :-- | :-- | :-- | :-- |
| 1 | `frontend/assets/js/utils/content-markers.js`, `frontend/assets/js/utils/markdown.js` and `frontend/assets/js/utils/excerpt.js` each list every marker type, `fn` included | Essay and response pages, Historiography pages | A marker shows as literal text in the body, or leaks into a list excerpt |
| 2 | An identifier badge for a manuscript identifier (technical or common name present) shows the common name, else the technical name, and links same-tab to its entry anchor on the Manuscripts page, built by `manuscriptEntryHref`, with no external-link icon; a draft manuscript renders its label unlinked. The generic `title` does not override a manuscript label, and non-manuscript identifiers keep their label order and external-link behaviour. `frontend/assets/js/evidence-detail.js` applies the same rule to panel items | Resource records, Evidence and challenge pages | A mention goes to an external webpage instead of its entry, or a draft badge points at a missing entry |
