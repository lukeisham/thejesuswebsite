# Public text helpers

Readers see stored writing as clear pages, with its sources and Bible references within reach.

## 1. Receives

| Input | Kind | From |
| :-- | :-- | :-- |
| `text` | `export` | Public detail, list and About pages in `frontend/assets/js/` |

## 2. Exposes

| Name | Kind | Used by |
| :-- | :-- | :-- |
| `renderRichText`, `parseRichTextDocument` | `export` | Essay and response pages, Evidence and challenge pages, Historiography pages, News and blog pages, Public text helpers, Document records, Publishing, Collections |
| `bodyFromRecord`, `hydrateRichTextVideos` | `export` | Essay and response pages, Evidence and challenge pages, Historiography pages, News and blog pages, Document records |
| `richTextPlainText`, `extractRichTextFigures`, `renderRichTextFigure` | `export` | Evidence and challenge pages, Publishing, Collections |
| `collectRichTextFootnotes` | `export` | Essay and response pages, Historiography pages |
| `EXTERNAL_LINK_ICON`, `getIdentifierLabel`, `isManuscriptIdentifier`, `manuscriptEntryHref` | `export` | Evidence and challenge pages, Document records, Archaeological sites |
| `identifierHref` | `export` | Evidence and challenge pages, Archaeological sites |
| `registryHref` | `export` | Archaeological sites, Map labels, Document records, About and resources pages, Resource records |
| `showDoi` | `export` | Essay and response pages, Historiography pages |
| `footnoteListHTML` | `export` | Essay and response pages, Historiography pages |
| `renderFootnoteSection` | `export` | News and blog pages, Evidence and challenge pages, Document records |
| `formatMlaCitation` | `export` | About and resources pages, Essay and response pages, Evidence and challenge pages, Historiography pages, News and blog pages, Document records |
| `renderCreatedEditedLine` | `export` | About and resources pages, Collections, Essay and response pages, News and blog pages, Document records |
| `formatDateShort` | `export` | News and blog pages |
| `renderExcerpt` | `export` | Collections, Evidence and challenge pages, News and blog pages |
| `formatVerse` | `export` | Arbor, Evidence and challenge pages, Timeline |
| `formatDate` | `export` | Essay and response pages, Evidence and challenge pages, Historiography pages, News and blog pages |
| `formatItemsLoaded` | `export` | Evidence and challenge pages |
| `linkVerseReferences` | `export` | Collections, Essay and response pages, Historiography pages, Resource records |
| `esvPassageUrl` | `export` | About and resources pages, Evidence and challenge pages, Timeline, Collections |
| `BOOK_FORMS` | `export` | About and resources pages |
| `ESV_ORIGIN` | `export` | ESV verses |
| `ERA_LABELS` | `export` | Evidence and challenge pages, Timeline |

## 3. Uses

| Name | Kind | Owner |
| :-- | :-- | :-- |
| `aiAttribute` | `export` | AI highlight |
| `https://pleiades.stoa.org` | `service` | Outside (an identifier registry) |
| `https://viaf.org` | `service` | Outside (an identifier registry) |
| `https://orcid.org` | `service` | Outside (an identifier registry) |
| `https://www.wikidata.org` | `service` | Outside (an identifier registry) |
| `https://collections.csntm.org` | `service` | Outside (a manuscript image library) |
| `https://www.deadseascrolls.org.il` | `service` | Outside (a manuscript image library) |
| `https://ntvmr.uni-muenster.de` | `service` | Outside (the INTF manuscript catalogue) |
| `https://lccn.loc.gov` | `service` | Outside (an identifier registry) |
| `https://www.trismegistos.org` | `service` | Outside (an identifier registry) |
| `https://search.worldcat.org` | `service` | Outside (an identifier registry) |
| `https://doi.org` | `service` | Outside (an identifier registry) |
| `https://edh.ub.uni-heidelberg.de` | `service` | Outside (an identifier registry) |
| `https://inscriptions.packhum.org` | `service` | Outside (an identifier registry) |
| `http://www.edr-edr.it` | `service` | Outside (an identifier registry) |
| `https://www.edb.uniba.it` | `service` | Outside (an identifier registry) |
| `https://papyri.info` | `service` | Outside (an identifier registry) |
| `https://rpc.ashmus.ox.ac.uk` | `service` | Outside (an identifier registry) |
| `https://pinakes.irht.cnrs.fr` | `service` | Outside (an identifier registry) |
| `escapeHTML`, `safeHref`, `html`, `raw` | `export` | Public DOM helpers |
| `figureTagSize`, `figureCaptionHTML` | `export` | Public figures |
| `https://www.esv.org` | `service` | Outside (ESV) |

## 4. Cross-module behaviour

Guide test: `api/tests/guide-public-text-helpers.test.js` covers rows 1 to 6 by text scan.

| # | Must hold | Other side | Breaks silently if violated |
| :-- | :-- | :-- | :-- |
| 1 | `frontend/assets/js/utils/rich-text.js` writes the fnref id on the footnote link for note N, `frontend/assets/js/utils/footnotes.js` links each note back to that id, and each page with a notes list builds it from the document's footnote nodes: essay, response and historiography pages with `footnoteListHTML`, blog, challenge and evidence pages with `renderFootnoteSection` | Essay and response pages, Historiography pages, News and blog pages, Evidence and challenge pages | A footnote's return arrow points at no link, or the notes list and the body number the same note differently |
| 2 | An identifier badge for a manuscript identifier (technical or common name present) shows the common name, else the technical name, and links same-tab to its entry anchor on the Manuscripts page, built by `manuscriptEntryHref` in `frontend/assets/js/utils/rich-text.js`, with no external-link icon; a draft manuscript renders its label unlinked. The generic `title` does not override a manuscript label, and non-manuscript identifiers keep their label order and external-link behaviour. `frontend/assets/js/evidence-detail.js` applies the same rule to panel items | Resource records, Evidence and challenge pages | A mention goes to an external webpage instead of its entry, or a draft badge points at a missing entry |
| 3 | `frontend/assets/js/utils/rich-text.js` renders the version 1 document contract (tolerating hyphenated legacy spellings of three block names and the forced break): blocks `paragraph`, `heading` with `level` 1 or 2 rendering as the first and second body heading levels, `pullQuote`, `blockquote`, `bulletList`, `orderedList`, `figure`, `video` and `table`; inline `text`, `mla`, `footnote`, `identifier` and `hardBreak`; marks `bold`, `italic`, `highlight` and `link` with relative or http and https hrefs only. Every text run, caption, alt text and attribute is escaped, an unknown block, inline node or mark renders nothing for that node and warns, and an atomic node with no linked row renders nothing. Table cells keep `header`, `align`, `colspan`, `rowspan`, `colwidth` and `content`. The frontend loads no editor library and receives no library HTML or model; a video requests nothing from `www.youtube-nocookie.com` until its play button is pressed | Essay records | Stored text reaches a page as raw HTML, a node the editor writes is dropped in public, or editor bytes ship to every visitor |
| 4 | Every body is a version 1 document: detail pages read the body and its plain-text shadow with `bodyFromRecord` and render the document direct through `renderRichText`, with no format marker and no format guessed from content. Atomic nodes resolve in every block kind. Excerpts and footnote lists read the plain-text shadow or the document, so no document JSON reaches a card or a notes list | Essay records, Evidence and challenge pages | A body is rendered through a second path that drops nodes, or JSON leaks into excerpts |
| 5 | A body figure renders its `alt` as the alt text and its `caption` then `credit` in the caption through `figureCaptionHTML`; an absent or empty `alt` renders no alt text, and the caption never stands in for it. The field contract is the shared picture contract in the Pictures guide row 2 | Public figures, Pictures | A screen reader hears the caption instead of the description, or the credit line vanishes |
| 6 | `renderRichText` links each common or technical name of the published manuscripts that its caller passes as `manuscripts` (the items of the public manuscripts list) where the name stands alone in a text run with no link mark. The link is same-tab to the entry anchor that `manuscriptEntryHref` also uses, and names link before verse references. `frontend/assets/js/evidence-detail.js` passes every published manuscript when it renders the evidence description | Evidence and challenge pages, Resource records | A manuscript named in a description stays plain text, or links somewhere other than its entry |
| 7 | A number links to its registry only through `registryHref` in `frontend/assets/js/utils/rich-text.js`, which holds every registry address. An address the admin typed wins on an identifier. Article text links a Wikidata, Pleiades, Library of Congress or GA number that follows its register's name (`TEXT_IDS`). It also builds the CSNTM, Dead Sea Scrolls library and INTF (Gregory-Aland number) addresses of a manuscript. IAA, MEGA-Jordan and Chinese historical numbers link to `about:blank` until their record pages are known. EDCS, CIL, IG, SEG, AE, LDAB and RIC numbers have no link. Guide test: `api/tests/guide-public-text-helpers.test.js` | Archaeological sites, Evidence and challenge pages | A number links to a wrong record, or two pages send it to different places |
