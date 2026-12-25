# Public figures

Numbers the figures in a page and sizes and captions figure nodes, so alt text, credit and orientation show the same way everywhere.

## 1. Receives

| Input | Kind | From |
| :-- | :-- | :-- |
| figure elements in the page | `element` | Public article pages |

## 2. Exposes

| Name | Kind | Used by |
| :-- | :-- | :-- |
| `numberFigures` | `export` | Essay and response pages, Evidence and challenge pages, Historiography pages, News and blog pages |
| `applyFigureOrientation` | `export` | Evidence and challenge pages |
| `figureTagSize` | `export` | Evidence and challenge pages, Public text helpers |
| `figureCaptionHTML` | `export` | Evidence and challenge pages, Public text helpers |

## 3. Uses

| Name | Kind | Owner |
| :-- | :-- | :-- |
| `escapeHTML`, `creditParts` | `export` | Public DOM helpers |

## 4. Cross-module behaviour

Guide test: `api/tests/guide-public-figures.test.js` covers rows 1 to 5 by text scan. Row 4 is also covered by `api/tests/guide-public-text-helpers.test.js` and `api/tests/guide-admin-editor-parts.test.js`.

| # | Must hold | Other side | Breaks silently if violated |
| :-- | :-- | :-- | :-- |
| 1 | `figureTagSize` in `frontend/assets/js/utils/figures.js` is the one sizing rule for a figure's tag: the document renderer (which the evidence Pictures section renders through) and the challenge picture take their width and height from it, and no second sizing rule sits in a page script. A figure outside the standard box is at most 720px wide and never wider than its stored pixels | Public text helpers, Evidence and challenge pages | Two figure paths reserve different boxes for the same picture, and the page shifts as it loads |
| 2 | `numberFigures` runs on first page load and after each infinite-scroll batch is added. Each figure gets its Fig. N label once per insert | Public article pages | Figures added later show no number, or the numbers repeat. The call covers the whole content container, because the count restarts at 1 on every call |
| 3 | `frontend/assets/css/components/figures.css` sets no `width` or aspect ratio on `.figure-standard img`, caps that image's height on the image rather than on the figure, so the `figcaption` below is never clipped, frees the tag's width for all three orientation classes once a picture is classified, so the height cap cannot stretch it, and `frontend/assets/js/utils/figure-orientation.js` leaves a picture with `data-stored-size` alone | Evidence and challenge pages | The tag size stops reserving the box, the unloaded picture collapses, or the caption is hidden beneath the picture |
| 4 | A document figure node carries exactly `pictureId`, `src`, `caption`, `alt`, `credit`, `align` and `size`, the shared picture contract fields: `pictureId` is the registry id or null before registration, `src` is a stored raster path and never a URL or SVG, an absent `caption`, `alt` or `credit` means the figure holds no value of its own, and the public page shows none because it never reads the registry, while an empty string is explicitly blank, `align` is null in flow or left or right, with no centre or full-width form, and `size` is the width-by-height pair set at insert. The renderer numbers figures in sequence with a Fig. label, shows caption then credit, draws a title marked with asterisks in italics and a credit part that ends in an https address as a link (Pictures guide row 10), uses `alt` as the alt text and never the caption in its place, and reserves the box from `size`. Evidence descriptions extract figure nodes to the Pictures section | Essay records, Public text helpers, Admin editor parts, Evidence records | A picture inserted in the editor loses its alt text, credit, alignment or reserved box on the public page, or evidence figures stay buried in the description |
| 5 | The figure-node fields are the shared picture contract stated in the Pictures guide row 2, equal across the editor schema, the public renderer and the picker result, and an absent `alt` renders no alt text: the caption is never the alt fallback | Pictures, Admin editor parts, Public text helpers | A picture inserted in the editor loses its alt or credit in public, or a screen reader hears the caption as the description |
