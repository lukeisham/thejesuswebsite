# Public figures

Numbers the figures in a page and reads figure nodes and the legacy figure shortcode, so captions, alt text, credit and orientation show the same way everywhere.

## 1. Receives

| Input | Kind | From |
| :-- | :-- | :-- |
| figure elements in the page | `element` | Public article pages |
| figure shortcode text in stored content | `snapshot` | Evidence and essay content |

## 2. Exposes

| Name | Kind | Used by |
| :-- | :-- | :-- |
| `numberFigures` | `export` | Essay and response pages, Evidence and challenge pages, Historiography pages, News and blog pages |
| `applyFigureOrientation` | `export` | Evidence and challenge pages |
| `parseFigureShortcodes` | `export` | Evidence and challenge pages |
| `FIGURE_SHORTCODE_PATTERN` | `export` | Evidence and challenge pages, Public text helpers |
| `figureTagSize` | `export` | Evidence and challenge pages, Public text helpers |
| `decodeFigureAttribute`, `figureAltText`, `figureCaptionHTML` | `export` | Evidence and challenge pages, Public text helpers |

## 3. Uses

| Name | Kind | Owner |
| :-- | :-- | :-- |
| `escapeHTML` | `export` | Public DOM helpers |

## 4. Cross-module behaviour

Guide test: `api/tests/guide-public-figures.test.js` covers rows 1 to 5 by text scan. Row 4 is also covered by `api/tests/guide-public-text-helpers.test.js` and `api/tests/guide-admin-editor-parts.test.js`.

| # | Must hold | Other side | Breaks silently if violated |
| :-- | :-- | :-- | :-- |
| 1 | The admin shortcode parser uses the same figure grammar as `FIGURE_SHORTCODE_PATTERN`. The grammar is written once in `frontend/assets/js/utils/figure-shortcodes.js`, and the admin copy must equal it | Admin editor parts (`admin/assets/js/admin-figure-shortcodes.js`) | A picture inserted in the editor is not read on the public page, or the reverse |
| 2 | `numberFigures` runs on first page load and after each infinite-scroll batch is added. Each figure gets its Fig. N label once per insert | Public article pages | Figures added later show no number, or the numbers repeat. The call covers the whole content container, because the count restarts at 1 on every call |
| 3 | `frontend/assets/css/components/figures.css` sets no `width` or aspect ratio on `.figure-standard img`, and `frontend/assets/js/utils/figure-orientation.js` leaves a picture with `data-stored-size` alone | Evidence and challenge pages | The tag size stops reserving the box, and the unloaded picture collapses |
| 4 | A document figure node carries exactly `pictureId`, `src`, `caption`, `alt`, `credit`, `align` and `size`, the shared picture contract fields: `pictureId` is the registry id or null before registration, `src` is a stored raster path and never a URL or SVG, an absent `caption`, `alt` or `credit` means the figure holds no value of its own, and the public page shows none because it never reads the registry, while an empty string is explicitly blank, `align` is null in flow or left or right floated with no centre or full-width form, and `size` is the width-by-height pair set at insert. The renderer numbers figures in sequence with a Fig. label, shows caption then credit, uses `alt` as the alt text and never the caption in its place, and reserves the box from `size`. Evidence descriptions extract figure nodes to the Pictures section exactly as legacy shortcodes were extracted | Essay records, Public text helpers, Admin editor parts, Evidence records | A picture inserted in the editor loses its alt text, credit, alignment or reserved box on the public page, or evidence figures stay buried in the description |
| 5 | The figure-node fields are the shared picture contract stated in the Pictures guide row 2, equal across the editor schema, the public renderer and the picker result; the legacy shortcode grammar carries the same fields as attributes in the fixed order `src`, `caption`, `alt`, `credit`, `align`, `size`, and an old shortcode without `alt` or `credit` still parses, with the caption as the alt fallback for that old figure only | Pictures, Admin editor parts, Public text helpers | A picture inserted in the editor loses its alt or credit in public, or an old body stops rendering its figures |
