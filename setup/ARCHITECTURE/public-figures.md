# Public figures

Numbers the figures in a page and reads the `[figure]` shortcode, so that captions, orientation and inserted pictures show the same way in every public article.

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

## 3. Uses

None.

## 4. Cross-module behaviour

Guide test: `api/tests/guide-public-figures.test.js` covers rows 1 to 3 by text scan.

| # | Must hold | Other side | Breaks silently if violated |
| :-- | :-- | :-- | :-- |
| 1 | The admin shortcode parser uses the same figure grammar as `FIGURE_SHORTCODE_PATTERN`. The grammar is written once in `frontend/assets/js/utils/figure-shortcodes.js`, and the admin copy must equal it | Admin editor parts (`admin/assets/js/admin-figure-shortcodes.js`) | A picture inserted in the editor is not read on the public page, or the reverse |
| 2 | `numberFigures` runs on first page load and after each infinite-scroll batch is added. Each figure gets its Fig. N label once per insert | Public article pages | Figures added later show no number, or the numbers repeat. The call covers the whole content container, because the count restarts at 1 on every call |
| 3 | `frontend/assets/css/components/figures.css` sets no `width` or aspect ratio on `.figure-standard img`, and `frontend/assets/js/utils/figure-orientation.js` leaves a picture with `data-stored-size` alone | Evidence and challenge pages | The tag size stops reserving the box, and the unloaded picture collapses |
