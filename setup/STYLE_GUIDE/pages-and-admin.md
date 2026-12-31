# Pages & Admin

Look up how pages behave, what they must provide for accessibility and speed, how they print, and how admin pages are laid out. You leave knowing the pattern to follow for a new page.

_Part of the [Style Guide](INDEX.md) — §10–13: UX patterns, accessibility & technical notes, print styles, admin page layouts._

---

## §10 UX Patterns & Interactions

### §10.1 Search

`/evidence/search.html`, linked in the sidebar. A View Switch (§8.23) at the top offers List (`/evidence/list.html`) and Search.

| Part | Rule |
|---|---|
| Input | Full width, `--text-h3` text, `56px` high, takes focus on load |
| Updates | Results update as the reader types, `300ms` after the last key. A hint below the input explains quotation marks for exact phrases |
| Record Type chips | One chip per result type: All, Evidence, Essays, Responses, Blog, News, Sites, Witnesses, Apologetics, World Events, Bible Verses. `?type=<type>` in the URL preselects a chip |
| Evidence filters | The Maps, Gospel Category and Era groups (§8.9). A chosen chip selects Evidence; another record type clears them |
| Results | Group by type under a heading "Type (count)". Each row has a `64px` thumbnail, the title, a snippet and a type badge |
| Match highlight | `<mark>`: `--accent-gold` background, inherited text colour, `2px` radius |
| States | Separate states for loading, empty input, no results and a failed request |

### §10.2 Filtering

The Evidence list (`/evidence/list.html`, with the same View Switch as Search) writes its active filter to the URL query, so a filtered view can be shared (§8.9).

### §10.3 Loading states

| Surface | Loading state |
|---|---|
| Detail pages | A shimmering `.skeleton` until data arrives |
| Lists, the Timeline and Maps | A spinner |

### §10.4 Empty states

`.empty-state`: a centered, `--text-muted` message in a block at least `240px` high.

### §10.5 Error states

| Case | Behaviour |
|---|---|
| A failed list load | An error message with a "Try again" button, plus an error toast (§8.18) |
| The 404 page | "404 — Page Not Found", then Ecclesiastes 3:6 (NIV) as a pull quote, with a "Home" button (primary) and a "Browse Evidence" button (secondary) |

### §10.6 Anchors

The page scrolls smoothly to in-page anchors.

---

### §10.7 Witness source buttons and hosted texts

| Part | Rule |
|---|---|
| Buttons | Below the witness record, three across and one column on a phone: read the passage, read the full work, see the original or earliest copy. Each has a second line that says where it leads, with ↗ for another site. A button with nothing behind it is left out. Not printed |
| About this text | Above every hosted text: its source, how it was formatted and, when the text has highlights, that the site owner chose them. The words say "I", never "we" |

## §11 Accessibility & Technical Notes

### §11.1 Accessibility

- Landmarks: `<nav>`, `<main id="main-content">`, `<article>`. Headings follow §5.3: one hidden `h1`, visible headings from `h2`.
- Every `<img>` has an `alt` attribute. A decorative thumbnail beside a title uses `alt=""` (HTML-2).
- Icon-only controls have an `aria-label` (§7.4).
- Keyboard focus shows a `2px solid var(--accent)` outline with a `2px` offset on every element. A few components use a different outline colour for contrast on their own surface.
- Colour is never the only signal. Era tints have labels, grid cells show numbers, and score bands show the score.
- Motion follows the reduced-motion rule in §6.4.

### §11.2 Performance

- Images use `loading="lazy"` or the `data-src` lazy loader.
- Upload WebP where possible.
- Inline critical CSS only when necessary for above-the-fold content (HTML-4).
- No external font requests. The site uses system font stacks only.
- **Upload size**: the server (`POST /uploads`, the single upload route) resizes each JPEG, PNG and WebP image to fit inside a `1440 × 1440` box, and stores a GIF untouched. The width is 2× the `720 × 480` standard figure box (§8.3.1), and the height lets a portrait stay sharp on a phone. An opaque PNG whose JPEG is under a quarter of its size is stored as JPEG. A smaller image is never enlarged.

### §11.3 Content structure

- Essays, responses and historiography pages carry `schema.org/ScholarlyArticle` JSON-LD. Blog posts carry `schema.org/BlogPosting`.
- Detail pages use slug URLs: `/<section>/<slug>`.

### §11.4 PWA / manifest

`frontend/assets/images/site.webmanifest`, linked from each page head.

| Property | Value |
|---|---|
| `theme_color`, `background_color` | `#F8F5F0` (`--bg-primary`) |
| `display` | `browser`. The site is a reference resource, not an app |
| `apple-touch-icon.png` | `180 × 180px` |
| Service worker, offline mode | None |

### §11.5 Technical notes

- Vanilla HTML, CSS and JS only: no frameworks, no build tools (SR-2, SR-3).
- Pages fetch data through the helpers in `api.js`.
- Stylesheets select by class, never by ID (CSS-5). A script may still find an element by `id`. `api/tests/guide-style-pages-and-admin.test.js` checks this.

---

## §12 Print Styles

The footer's Print button calls `window.print()`. Two print styles share the family: MLA manuscript style for essay, response and historiography pages, and the same family without the manuscript header for blog, challenge and evidence pages, both from `frontend/assets/css/pages/journal-print.css`. The general academic reset below owns every other page.

### §12.1 What prints

| Prints | Never prints |
|---|---|
| The main content column: article body, headings, verses, citations, pictures | The sidebar and its toggle, the footer, the skip link, the page info row, filters, buttons, search bars, toasts, modals, drawers and any `nav` |

### §12.2 MLA manuscript style (essay, response, historiography)

| Element | Rule |
|---|---|
| Page | A4, `2.54cm` (1 inch) margins. A running header with the title and a page number prints only where the browser supports page margin boxes; it is never promised where unsupported |
| Font and spacing | Serif 12pt, double-spaced body, first-line paragraph indent, black on white |
| Title block | Centred title, then author and date as the page holds them. Abstract and keywords print after the title block, unboxed |
| Headings | Unnumbered in print, kept with the text after them |
| Columns | Single column always; the two-column screen layout never prints in two columns |
| Bibliography | Headed Works Cited in print, hanging indent |
| Footnotes | A notes list after the body; return arrows do not print |
| Figures, tables, pull quotes | Kept with their captions, never split awkwardly; table header rows repeat, borders solid black; aligned figures print full-width and un-floated; pull quotes centred and kept; highlight prints without its background |
| Links and citations | Plain black text, no underline, no URL; superscript and parenthetical citations legible without colour |

Blog, challenge and evidence pages print in the same family at article leading, without the manuscript header; evidence keeps its template order (Pictures, Description, Bibliography).

### §12.3 General academic style (every other page)

| Element | Rule |
|---|---|
| Colour | White background, black text (`--color-black`) throughout. No colour accents |
| Font | `Georgia, serif` |
| Sizes | Body 11pt, `h1` 14pt, `h2` / `h3` 12pt. Headings black and bold |
| Spacing | Line height 1.5. Page margin `2cm` |
| Verse blocks | Indented `1.5cm`, no fill, `2px solid var(--border-strong)` left border |
| Images | Inline, at most the page width. Captions 9pt, upright, with the title of a work in italic |
| Links | Plain black text with no underline and no URL |
| Decoration | No shadows, no border-radius, no background fills |
| Breakout blocks | Inline, no fill, `3px solid var(--border-strong)` left border |
| Body tables | Solid black cell borders |
| Response pages | Strength dots print as black circles: filled solid, empty outlined |
| Timeline, Arbor and Maps | Controls hidden; dots, nodes and pins print in black |

### §12.4 Page breaks

- `page-break-inside: avoid` on cards, verse blocks, figures and diagram canvases.
- A printed page has no screen-height minimum, so it never ends in a blank sheet.
- A map and its title print on one sheet, with the pins on their places.
- Two utility classes, `.page-break-before` and `.page-break-inside-avoid`, work on any element.

## §13 Admin Page Layouts

The admin uses its own colour tokens (§1.7) and typography (§2.5). Every page shares one shell. The admin stylesheets are separate from the frontend's (D-017).

### §13.1 Global admin shell

`.admin-shell`, a grid of `220px` and `1fr` on desktop. Below 768px it is one column (§13.1 Phones).

| Part | Rule |
|---|---|
| Sidebar | `220px`, fixed, full height, `--admin-sidebar-bg`. Links use `--admin-sidebar-text`. Hover: `--admin-sidebar-hover` background. Active: `--admin-sidebar-active` background and a `3px` left border in `--admin-accent`. The links follow the public menu's order. Related links sit in folding groups with 11px uppercase titles, and only the group of the current page starts open. The sidebar is always visible and has no toggle of its own. A Logout link stays at the bottom. Phones differ (next row) |
| Phones (below 768px) | One column: sidebar, top bar, then main area. The sidebar is in the page flow at full width, capped at `--admin-sidebar-phone-max-height` (`40vh`), and scrolls inside that cap. The page scrolls as a whole, edit pages included |
| Top bar | `--admin-surface` with a `1px solid var(--admin-border)` bottom edge, at least `56px` high. Page title (`1.1rem`, weight 600) on the left; action links on the right |
| Main area | `--space-lg` (24px) padding, scrolls |
| Edit pages | `.admin-form-grid` has a flexible left column and a `320px` right column, with a `24px` gap. Left: the content fields. Right: classification and metadata cards. The actions "Save", "Publish" or "Unpublish", and "Cancel" sit in the top bar, which stays while the form scrolls, with the save messages under it. Delete stays at the foot of the form. The evidence columns differ (§13.2) |

The guide test `api/tests/guide-style-pages-and-admin.test.js` checks the top bar page title.

### §13.2 Pages

Paths under `admin/`.

| Path | Layout |
|---|---|
| `index.html` | Dashboard. A filter bar (Search, Type, Status) over two tables: "Recent changes" (the ten last changed records), then "All content, drafts first". A filter gives one table, drafts first. Columns: ID, Type badge, Title (links to its edit page), Status badge, Updated. The top bar has an "Open Site" link |
| `auth/login.html` | Centered card on `--admin-bg`: `max-width: 400px`, `--admin-surface`, `1px solid var(--admin-border)` with a `4px` `--admin-accent` left edge, `16px` radius, `--space-2xl` padding. Title "Admin Sign In" and one "Sign in with Passkey" button. A status line sits below it. `login.html?signedout=1` shows a signed-out message |
| `auth/register.html` | The same card. "Register Passkey" needs `?setupToken=` in the URL |
| `evidence/index.html` and every other record list | One shared list: Search by title, a Status filter and Clear, then a table of Title, the type's own columns, Status and Actions (Edit, Publish or Unpublish, Delete). Delete asks first. Evidence adds Category, Era and Location filters, a "Bulk Ops" link and a bulk upload box |
| `evidence/new.html`, `evidence/edit-[id].html` | Edit-page grid (§13.1). The edit page starts with a strip of facts and gaps. Middle: the content, then footnotes, sources, connections and pictures. Right: status, category buttons and the other choices, then closed sections for MMDD and formatting help. "Save all" also saves a changed map pin and MMDD card |
| `evidence/bulk.html` | Gap filter chips over a checkbox table (Title, Category, Era, Verse, Pin, Sources, Status). Set category, Set era, Add to list and Import changes show a review of old and new values, and save only on "Apply". Publish, Unpublish and Delete ask for confirmation in a browser dialog. "Export selected (JSON)" writes a file that Import takes back |
| `essays/`, `debate/`, `blog/`, `historiography/` | `index.html` is the shared record list, with a "+ New …" button. Essays and Blog add a Created column, Responses add Challenge and Created, and Historiography adds Period and Created. `new.html` and `edit-[id].html` use the edit-page grid. Essays, responses and historiography forms have a two-column checkbox (§9.4.2) |
| `debate/popular-challenges/`, `debate/academic-challenges/` | The same pattern as above, one folder per challenge type |
| `collections/index.html`, `identifiers/index.html` | Table with a "+ New …" button. Identifiers columns: ID, Title, External URL, Type, Published, Actions |
| `manuscripts/index.html` | The Manuscripts backend: a chronological table (drafts in place with a Published/Draft badge, undated last and flagged in words), filters for All, Published, Draft, Missing date, Missing location, No webpage and Never mentioned, and search. One editor panel with plain labels — Common name, Technical name, Date shown, Earliest year and Latest year each with a BC/AD choice, Location (where it is held now, `(Thing, City, Country)`), Description, and Webpages as repeatable Label + Address rows with add, remove and move up/down — plus a live preview line of the public entry and its mention badge. Each row shows its mention count, a View entry link and a Copy `[id:N]` button. Save, Publish/Unpublish and Cancel follow §13.1 |
| `resources/index.html`, `resources/<key>.html` | One page per category. A drag-to-reorder list: drag handle, title (editable), URL (editable), description, delete. "+ Add Item" adds a row. "+ Add Subheading" adds a section row (dashed border, `--admin-surface-hover` fill, title only) that groups the items below it on the public page. "Save All Changes" saves the list |
| `wikipedia/index.html` | Drag-to-reorder rank list: handle, rank position, article title, URL, plus and minus counts |
| `news/index.html` | Table of link entries. "+ Add Article" opens a modal form |
| `diagrams/arbor.html`, `timeline.html`, `maps.html` | Canvas editors, each with its own toolbar and side panel and its own stylesheets in `assets/css/admin-diagrams/`. In the timeline editor a dot follows the pointer while you drag it, at any zoom, and stays inside its own period. Dots have no titles; hovering one shows the same tooltip as the public page. The Save button shows the number of staged moves. A click on a dot opens its panel, a drag does not. Headings sit in the same band as on the public timeline (§8.7.1) |
| `pictures/index.html` | The Pictures page: a thumbnail grid of every registered picture, with search, used, unused and missing-alt, missing-caption and missing-credit filters, tag and record-type narrowing and sort. Clicking a thumbnail opens its detail: the picture, its alt, caption, credit, tags and decorative flag for editing, its usages linking to the records that use it, and delete, refused while the picture is in use. Upload from this page goes through the same pipeline as every editor. `api/tests/guide-style-pages-and-admin.test.js` checks this row |
| `settings/index.html` | One column, at most `600px` wide: site metadata fields, then a passkey list |
| `analytics.html` | A row of chips: Last 7, 30 (default) or 90 days. Below: stat cards, then sections for Page Views (Page, Views, Unique, Trend sparkline), External Referrers, Top Countries, Devices, Search Terms and Bot Traffic. Sparklines are inline SVG `<polyline>`s with no chart library. Read-only. Data from `GET /analytics` |

### §13.3 Rich-text editor

Record editors for essays, responses, historiography, blog posts, challenges and evidence always mount the rich-text editor for the body field, for new and existing records alike, and saving writes a document. Abstract, author bio and other plain fields stay plain textareas.

| Part | Rule |
|---|---|
| Toolbar | House toolbar in the author's words (Bold, Italic, Heading, Subheading, lists, Quote, Link, Table, Picture, Pull quote, Cite, Footnote, Undo, Redo), naming only the features that editor has. No library chrome, labels or shortcuts beyond the enabled set; Highlight shows only in the witness text editors |
| Surface | Typography matches the public body measure so editing is the preview. Browser spellcheck on, `lang="en-AU"`. Atomic citations, footnotes, identifiers, figures, pull quotes and videos show as chips or blocks that click to edit; a broken citation is visible as broken |
| Table controls | Shown while the cursor is in a table: add and remove rows and columns, header row, column alignment. Existing spans and widths are locked-but-intact, with no merge, split or resize control |
| Paste | Word, Google Docs and web paste is cleaned to the basic set, pasted pictures upload and insert, dropped meaning is named in a toast, and paste-as-plain-text is always available |
| Phone | Toolbar targets at least 44px, visible `:focus-visible`, sticky toolbar that survives the on-screen keyboard, and table editing without horizontal page scroll at phone width |
| Failure | A missing or mismatched editor library shows a visible error in the field and blocks saving that body; never a silent dead field |
| Stylesheets | Editor pages only, per page: the vendored library stylesheet first and untouched, the house override stylesheet after it. The admin stylesheet imports neither, and the public frontend loads no editor assets |
