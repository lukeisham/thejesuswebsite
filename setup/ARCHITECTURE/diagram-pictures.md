# Diagram pictures

A reader explores a diagram of one subject, such as the dating of the life of Jesus, with a key in text and links to records, which the admin can improve without a code change.

## 1. Receives

| Input | Kind | From |
| :-- | :-- | :-- |
| Pointer, keyboard and zoom | `user action` | Visitor |
| Layer switch, view switch, label, copy, marker selection and year columns | `user action` | Visitor |
| Record links, label words, highlight, drawn parts, highlight sequence and edited lines of words | `user action` | The admin |
| Steps through the highlight sequence | `user action` | Visitor |

## 2. Exposes

| Name | Kind | Used by |
| :-- | :-- | :-- |
| `/diagrams/life.html`, `/diagrams/birth.html`, `/diagrams/death.html`, `/diagrams/jerusalem.html` | `element` | Arbor, Publishing |
| `diagrams`, `diagram_records`, `diagram_witnesses`, `diagram_parts`, `diagram_texts` | `table` | Database |
| `/diagrams/life-argument.json`, `/diagrams/life-argument.txt`, `/diagrams/life.pdf` | `element` | Publishing |
| `GET /diagrams/:slug` | `route` | Public data access |
| `api/routes/diagrams.js` | `export` | API wiring |
| `/admin/diagrams/pictures.html` | `element` | Admin shell |

## 3. Uses

| Name | Kind | Owner |
| :-- | :-- | :-- |
| `mountPanZoom` | `export` | Diagram gestures |
| `.diagram-viewport`, `.diagram-world` | `class` | Diagram gestures |
| `.view-switch` | `class` | Public components |
| `--z-map-fullscreen`, `--z-map-fullscreen-controls` | `global` | Public design tokens |
| `getDiagram` | `export` | Public data access |
| `db` | `export` | Configuration |
| `cachedStatement` | `export` | Database access |
| `ERRORS`, `sendError`, `sendValidationError`, `requireAuth` | `export` | Server core |
| `evidence` | `table` | Evidence records |
| `witnesses` | `table` | Document records |
| `GET /evidence/admin` | `route` | Evidence records |
| `Admin`, `AdminLayout` | `global` | Admin shell |
| `AdminHttp`, `AdminAuth` | `global` | Admin API client |
| `showToast` | `global` | Admin components |
| `copy:prepare` | `global` | Site chrome scripts |
| `creativecommons.org` | `service` | Outside (Creative Commons), linked in the credit of a copied list |
| `REUSE_TERMS` | `export` | Server core |
| `escapeHTML` | `export` | Server core |

## 4. Cross-module behaviour

Guide test: `api/tests/guide-diagram-pictures.test.js` covers rows 2 to 10, 13, 15 to 17 and 19 to 22.

| # | Must hold | Other side | Breaks silently if violated |
| :-- | :-- | :-- | :-- |
| 1 | The Diagrams switch lists the same published diagrams, in the same order, on `frontend/diagrams/thematic.html` and on each diagram picture page. A draft page lists itself too | Arbor | A reader on one diagram cannot reach another |
| 2 | Each `data-key` in a drawing has one key item with the same `data-key`, and a number drawn there has the same place in the key list | None. | An element has no label, or a number points the reader to the wrong place |
| 3 | Each diagram picture page has the `diagram-fullscreen-toggle` button in the footer toolbar and links `diagram-picture-fullscreen.css`. `diagram-picture-fullscreen.js` sets the class `diagram-fullscreen` on the body, and that stylesheet hides the sidebar, headings, key and footer text by their class names and keeps the zoom controls over the picture. `Escape` leaves full screen and does not reach the sidebar's own `Escape` listener (checked by `api/tests/guide-diagram-pictures.test.js`) | Public page shell, Public components | A page has no full-screen view, or the sidebar or footer stays over the picture |
| 4 | Each `element_key` that `database/schema.sql` or a migration links is a `data-record` in that diagram's drawing | Database | A record link never appears, with no error |
| 5 | `diagram-copy-image.js` writes the computed colours onto the copy, so a data drawing names its colours by class in `diagram-data.css` and by no other stylesheet, and the callouts of a visual diagram take theirs from `diagram-visual.css` | Public design tokens | A copied picture is black or loses a part |
| 6 | The `data-diagram-class` of each diagram picture page is the `diagram_class` that `database/schema.sql` gives its slug | Database | A diagram takes the look and layers of the wrong class |
| 7 | Each direction and state that a visual diagram page offers has its picture, and one label point in `jerusalem-labels.js` for each key item. `api/scripts/diagrams/build-jerusalem.js` writes both, and its `FRAME` leaves the label columns that `diagram-views.js` draws in | None. | A view is blank, or its labels point to the wrong places |
| 8 | A saved label or highlight replaces what the page draws, and the page keeps its own when the read fails or a field is empty (checked by `frontend/assets/js/diagram-picture/tests/diagram-parts.test.js`) | None. | A reader sees old or empty words |
| 9 | The part shapes of `database/schema.sql` are those of `api/routes/diagrams.js`, and each highlight band of a data drawing has its own `data-band`, the key that the dashboard saves | Database | A band cannot be switched off, or a drawn part cannot be saved |
| 10 | Each diagram route under `/admin` and each diagram write mounts `requireAuth` | Server core | Anyone can change what readers see |
| 11 | The reader steps through the parts in `step_number` order, which only `PUT /diagrams/:slug/sequence` writes, so saving or resetting one part keeps its place (checked by `api/tests/diagram.model.test.js`) | None. | An edit to a label silently drops a step from the sequence |
| 13 | Every drawn word of a data diagram, each line of its key, and its heading, footnote and any introduction, sits in an element with a `data-text` key that is unique in its page. A keyed element holds plain text only | None. | A line cannot be reworded, two lines take the same words, or a save wipes what is nested in a line |
| 14 | A saved line replaces the page's words, which stay when the read fails (checked by `frontend/assets/js/diagram-picture/tests/diagram-text.test.js` and `frontend/assets/js/diagram-picture/tests/diagram-parts.test.js`) | None. | A reader sees old or empty words |
| 15 | The dashboard selects a part by the attributes that `frontend/assets/js/diagram-picture/diagram-parts.js` finds it by (`data-key`, `data-record`, `data-band`), and a line by `data-text` | None. | A click in the preview selects nothing, or a saved part is not drawn |
| 16 | The boxes of the dashboard take the lengths that `api/routes/diagrams.js` accepts for a label title, a label text and a line | None. | The admin types words that the save refuses |
| 17 | The preview relies on what the public page sets and names: `data-diagram-ready`, `.diagram-picture-key` and `.diagram-picture-footnote` | None. | The dashboard shows the page's old words, or treats hidden lines as drawn ones |
| 18 | One selection has one set of boxes and one Save, and a part with lines in the key edits its pop-up through those lines. Typing that is not saved is dropped only after the admin agrees (checked by `admin/tests/admin-diagram-dashboard.test.js`) | None. | Two boxes change the same words, or a click loses an edit |
| 19 | A drawing's own steps are its `data-step` parts, numbered 1 upward in page order, each with `display="none"`, and each name in `data-lights` is a `data-key` of that drawing. A saved sequence replaces them, and `data-step-rest` shows when no step is current (also checked by `frontend/assets/js/diagram-picture/tests/diagram-sequence.test.js`) | None. | A step lights nothing, or every step's words are drawn on top of each other |
| 20 | Each `data-impact` part names in `data-impact-note` a `data-text` line of its page, its ranges are lengths along the drawing, and the drawing gives `data-impact-area`, where they are lit (also checked by `frontend/assets/js/diagram-picture/tests/diagram-impact.test.js`) | None. | A right-click lights nothing, or gives no reason |
| 21 | The life bar of the Life diagram and the key between its generated comments come from `api/scripts/diagrams/dating-argument.json` through the generator beside it: Biblical data are tests, outside data are weights, and the dates follow. Its ruler bars give `data-reign` and `data-year`, and a reign that the weights change stops the run | None. | The drawn dates drift from the tests and weights that an agent reads |
| 22 | Each `data-marks` name on a piece of evidence is the name of a drawn Biblical marker (also checked by `frontend/assets/js/diagram-picture/tests/diagram-select.test.js`) | None. | A piece of evidence never lights with any marker |
| 23 | Each data diagram and visual diagram page prints as one landscape A4 sheet, from the `@page` rule and print styles of `diagram-picture.css`, and answers `copy:prepare` with the key below the drawing as a list that ends with the credit (checked by `frontend/assets/js/diagram-picture/tests/diagram-copy-text.test.js`) | Site chrome scripts | A print runs to several sheets, or a copied list has no credit |
| 24 | `life-argument.json`, `life-argument.txt` and `life.pdf` are made from the same argument and page, and both `llms.txt` copies and the page head name them. An admin's saved words change what a reader sees, not these files (checked by `api/tests/guide-diagram-pictures.test.js`) | Publishing | An agent gives its human an old date or picture |
