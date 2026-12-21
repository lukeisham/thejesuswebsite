# Public text helpers

Readers see stored writing as clear pages, with its sources and Bible references within reach.

## 1. Receives

| Input | Kind | From |
| :-- | :-- | :-- |
| `text` | `export` | Public detail, list and About pages in `frontend/assets/js/` |

## 2. Exposes

| Name | Kind | Used by |
| :-- | :-- | :-- |
| `renderMarkdown` | `export` | Public text helpers |
| `renderRichText`, `parseRichTextDocument` | `export` | Public text helpers |
| `bodyFromRecord`, `hydrateRichTextVideos` | `export` | Essay and response pages, Evidence and challenge pages, Historiography pages, News and blog pages |
| `richTextPlainText`, `extractRichTextFigures`, `renderRichTextFigure` | `export` | Evidence and challenge pages |
| `collectRichTextFootnotes` | `export` | Essay and response pages, Historiography pages |
| `parseContentBody` | `export` | Essay and response pages, Evidence and challenge pages, Historiography pages, News and blog pages |
| `EXTERNAL_LINK_ICON`, `getIdentifierLabel`, `isManuscriptIdentifier`, `manuscriptEntryHref` | `export` | Evidence and challenge pages |
| `footnoteListHTML` | `export` | Essay and response pages, Historiography pages |
| `formatMlaCitation` | `export` | Essay and response pages, Evidence and challenge pages, Historiography pages, News and blog pages |
| `renderCreatedEditedLine` | `export` | About and resources pages, Collections, Essay and response pages, News and blog pages |
| `formatDateShort` | `export` | News and blog pages |
| `renderExcerpt` | `export` | Collections, Evidence and challenge pages, News and blog pages |
| `formatVerse` | `export` | Arbor, Evidence and challenge pages, Timeline |
| `formatDate` | `export` | Essay and response pages, Evidence and challenge pages, Historiography pages, News and blog pages |
| `formatItemsLoaded` | `export` | Evidence and challenge pages |
| `linkVerseReferences` | `export` | Collections, Essay and response pages, Historiography pages, Resource records |
| `esvPassageUrl` | `export` | About and resources pages, Evidence and challenge pages, Timeline |

## 3. Uses

| Name | Kind | Owner |
| :-- | :-- | :-- |
| `escapeHTML`, `safeHref`, `html`, `raw` | `export` | Public DOM helpers |
| `FIGURE_SHORTCODE_PATTERN`, `figureTagSize`, `decodeFigureAttribute`, `figureAltText`, `figureCaptionHTML` | `export` | Public figures |
| `https://www.esv.org` | `service` | Outside (ESV) |

## 4. Cross-module behaviour

Guide test: `api/tests/guide-public-text-helpers.test.js` covers rows 1 to 5 by text scan.

| # | Must hold | Other side | Breaks silently if violated |
| :-- | :-- | :-- | :-- |
| 1 | `frontend/assets/js/utils/content-markers.js`, `frontend/assets/js/utils/markdown.js` and `frontend/assets/js/utils/excerpt.js` each list every marker type, `fn` included | Essay and response pages, Historiography pages | A marker shows as literal text in the body, or leaks into a list excerpt |
| 2 | An identifier badge for a manuscript identifier (technical or common name present) shows the common name, else the technical name, and links same-tab to its entry anchor on the Manuscripts page, built by `manuscriptEntryHref` in `frontend/assets/js/utils/rich-text.js`, with no external-link icon; a draft manuscript renders its label unlinked. The generic `title` does not override a manuscript label, and non-manuscript identifiers keep their label order and external-link behaviour. `frontend/assets/js/evidence-detail.js` applies the same rule to panel items | Resource records, Evidence and challenge pages | A mention goes to an external webpage instead of its entry, or a draft badge points at a missing entry |
| 3 | `frontend/assets/js/utils/rich-text.js` renders the version 1 document contract (tolerating hyphenated legacy spellings of three block names and the forced break): blocks `paragraph`, `heading` with `level` 1 or 2 rendering as the first and second body heading levels, `pullQuote`, `blockquote`, `bulletList`, `orderedList`, `figure`, `video` and `table`; inline `text`, `mla`, `footnote`, `identifier` and `hardBreak`; marks `bold`, `italic`, `highlight` and `link` with relative or http and https hrefs only. Every text run, caption, alt text and attribute is escaped, an unknown block, inline node or mark renders nothing for that node and warns, and an atomic node with no linked row renders nothing. Table cells keep `header`, `align`, `colspan`, `rowspan`, `colwidth` and `content`. The frontend loads no editor library and receives no library HTML or model; a video requests nothing from `www.youtube-nocookie.com` until its play button is pressed | Essay records | Stored text reaches a page as raw HTML, a node the editor writes is dropped in public, or editor bytes ship to every visitor |
| 4 | Dual-read takes the format from the record's format marker, never guessed from content: `parseContentBody` renders a document body through `renderRichText` and a markdown body through the legacy marker and markdown path, and `renderMarkdown` is called only from the transition files `frontend/assets/js/utils/content-markers.js` and `frontend/assets/js/utils/markdown.js`. Atomic nodes resolve in every block kind in a document; markers inside headings, lists and tables staying literal is a markdown-only limitation. Excerpts and footnote lists read the plain-text shadow or the document, so no document JSON or markdown syntax reaches a card or a notes list | Essay records, Evidence and challenge pages | A legacy body is read as a document or the reverse, or JSON and marker syntax leak into excerpts |
| 5 | A body figure renders its `alt` as the alt text and its `caption` then `credit` in the caption, through `figureAltText` and `figureCaptionHTML`, in whichever body format is live; the caption stands in as alt only for an old figure that carries no alt, never for a figure node or a shortcode with an alt attribute. The field contract is the shared picture contract in the Pictures guide row 2 | Public figures, Pictures | A screen reader hears the caption instead of the description, or the credit line vanishes |
