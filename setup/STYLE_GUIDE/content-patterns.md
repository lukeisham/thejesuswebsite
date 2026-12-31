# Content patterns

_Part of the [Style Guide](INDEX.md) — §9: content-specific patterns._

Look up how each kind of content page is laid out before you build or change one. You leave with its parts and tokens, so pages of one kind look alike.

---

## §9 Content-Specific Patterns

| § | Pattern | § | Pattern |
|---|---|---|---|
| 9.1 | Body Formatting and Tables | 9.11 | News & Blog Landing |
| 9.2 | Home | 9.12 | News Articles |
| 9.3 | Evidence Detail Page | 9.13 | Wikipedia Ranked List |
| 9.4 | Contextual Essays | 9.14 | Wikipedia Grid Details |
| 9.5 | Timeline View | 9.15 | Resources Lists |
| 9.6 | Map View | 9.16 | About Page |
| 9.7 | Challenges (Ranked Lists) | 9.17 | Arbor Diagram |
| 9.8 | Response Pages | 9.18 | Verse & Code Blocks |
| 9.9 | Historiography Pages | 9.19 | Images |
| 9.10 | Blog Posts | 9.20 | Evidence Site Map |

### §9.1 Body Formatting and Tables (body content)

Essay, response, historiography, blog and challenge bodies, challenge summaries and evidence descriptions are written in the rich-text editor and stored as a version 1 JSON document (§14). Abstract, author bio, breakouts, collections, resources, news, identifiers and MLA source fields stay plain text.

The basic formatting set, and nothing beyond it:

| Kind | Rule |
|---|---|
| Marks | Bold, italic and a basic link (relative, `http:` or `https:` only). Highlight renders where a document carries it; only the witness text editors have a button for it |
| Blocks | Paragraph, Heading and Subheading (the two body heading levels, rendered `h2` and `h3` under the page `h1`), block quote, flat bulleted and numbered lists, table, picture figure, pull quote in every body type, video where the type has it, and a forced line break |
| Atomic inserts | MLA citation, footnote and identifier nodes inserted from their panels, never hand-typed markers |
| Out | Colours, fonts, sizes, underline, strikethrough, alignment, code, horizontal rules, nested lists and deeper headings |

Tables render as `.content-table` (look: §8.12). The editor inserts a grid by rows and columns and, with the cursor in a table, adds and removes rows and columns, switches the header row and aligns a column. Existing column alignment, column widths and merged cells (`colspan` / `rowspan`) are preserved locked-but-intact: they render as stored and no merge, split or resize control is offered.

### §9.2 Home (`index.html`)

- One centered column. The sidebar follows the default rule in §5.1 (open from `768px`).
- The footer of §5.2. No breadcrumbs.

| Part | Rule |
|---|---|
| Hero | A figure at most `--measure-reading` wide, with a numbered caption |
| Title block | Site title (`--text-h1`, serif, 700; `--text-h2` below `768px`) and tagline (`--text-h3`, `--text-secondary`) |
| Sections | Centered title (`--text-h2`), body at most `--measure-reading` wide, justified, `--text-secondary`. Each section has `--space-3xl` vertical padding (`--space-2xl` below `768px`) and a `1px solid var(--border)` rule above it (except the first) |

### §9.3 Evidence Detail Page

- Content column: at most `--container-max`, one column. Breadcrumbs above it.
- Order: hero, Pictures, Description, Bibliography, then an italic, muted `--text-small` dates line (§5.2) and, in the same style, the record number and PURL line. Sections are divided by `1px solid var(--border)`. The Pictures and Description headings are hidden.
- Hero: title in `--text-h1`; primary verse in monospace `--text-h4`, `--text-secondary`.
- Arbor diagram: §9.17.

| Part | Rule |
|---|---|
| Pictures | The primary image and every figure node render in the Pictures section, above the description. Non-aligned figures use the standard figure box (§8.3.1, `.figure-standard`). Aligned figures (`align` left or right) keep their side float instead. Only this module uses the standard box. Essays, responses, historiography, blog and challenge bodies render figures at their natural size |
| Page info row | A full-width band below the article. `--bg-surface-alt` fill, a `1px solid var(--border)` top edge, `--space-xl --space-lg` padding. Its content aligns with the article column. Panels sit side by side and wrap. Panel headings: `--text-small`, weight 600, `--text-secondary`. The Identifiers panel is the only panel. The whole row is hidden when it is empty |

### §9.4 Contextual Essays (journal article format)

Essays render as journal articles. The root element is `<article class="journal-article">` (HTML-1) with `schema.org/ScholarlyArticle` JSON-LD.

Essays, Responses and Historiography detail pages share the `journal-header.css`, `journal-body.css`, `journal-footer.css` and `journal-two-column.css` style sheets. §9.8 and §9.9 list only what differs from Essays.

#### §9.4.1 Title block

Centered, no hero image, `--space-2xl` top and `--space-xl` bottom padding.

| Part | Rule |
|---|---|
| Title | `h2` (the page `h1` is the hidden header, §5.3), serif, `--text-h1`, weight 700, `--text-primary` (`--text-h2` below `768px`). No subtitle |
| Byline | Author name, `0.9375rem`, `--text-secondary`. An optional author bio sits below it: `--text-xs`, italic, `--text-muted`, at most `400px` wide |
| Date | `--text-xs`, `--text-muted`, long form such as "15 June 2025". It shows the publish date, or the creation date when none exists. No "Published" prefix. No revision date |
| DOI line (optional) | `DOI: <value>`, `--text-2xs`, `--text-muted`. Hidden when the row has no DOI |
| Abstract | A block at most `--measure-reading` wide, `--bg-surface-alt` fill, `1px solid var(--border)`, `--radius-md`, `--space-lg` padding. Label "Abstract" at `--text-h4`, weight 600. Body `0.9375rem`, `--text-secondary`, `--leading-body`. The text comes from the `abstract` column (plain text, at most 2000 characters). The block is hidden when the column is empty. The page description uses the abstract when one exists |
| Keywords | Label "Keywords:" (`--text-2xs`, weight 600, `--text-secondary`) followed by Content Badges (§8.6) on one wrapping line. The list comes from the `metadata_keywords` column, split on commas. Hidden when empty |

#### §9.4.2 Body

| Part | Rule |
|---|---|
| Reading column | `--measure-reading` (680px), centered, `--space-md` side padding. Body text `1rem` (`0.9375rem` below `768px`), `--leading-long` (1.7), `--text-primary`, paragraphs spaced by `--paragraph-gap` |
| Two-column layout (≥1280px) | Set per row by the `two_column = 1` flag on essays, responses and historiography (admin checkbox). The body gets 2 columns, `--space-2xl` gap and a `1px solid var(--border)` rule between them, and it drops the column width cap. Figures and block quotes span both columns; a side-aligned figure sits at its side without text wrap. The title block, abstract and keywords stay single column. Below `1280px` the body is one column |
| Block quotes | Distinct from verse blocks (§9.18). Left border `var(--quote-rule-width) solid var(--accent-light)`; transparent background. The same in every body type (`components/quotes.css`). Italic, `--text-secondary`. Padding `--space-md --space-lg`. Margin `--space-lg 0`. A `<footer>` or `<cite>` inside the quote shows the attribution: `--text-xs`, `--text-muted`, not italic, on its own line |
| Figures | The Pictures / Figures component (§8.3), from figure nodes (§14.1.1). Numbering runs through the whole essay |

#### §9.4.3 Section headings

Numbered by CSS counters, never by hand. Body headings come from the editor's Heading and Subheading levels; the References heading is the page's own.

| Level | Number | Font | Size | Colour | Margin top / bottom |
|---|---|---|---|---|---|
| `h2` | "1", "2", … | Serif, weight 600 | `--text-h2` | `--text-primary` | `--space-2xl` / `--space-md` |
| `h3` | "1.1", "1.2", … | Serif, weight 600 | `--text-h3` | `--text-primary` | `--space-xl` / `--space-sm` |
| `h4` | "1.1.1", … | Serif, weight 600 | `--text-h4` | `--text-secondary` | `--space-lg` / `--space-xs` |

- The number comes before the text, separated by two non-breaking spaces, in `--accent`. Example: "2.3  Manuscript Evidence".
- `h2.unnumbered` skips the counter. The "References" heading uses it.

#### §9.4.4 Footnotes, references and states

| Part | Rule |
|---|---|
| Footnotes | A `1px solid var(--border)` rule with `--space-lg` margin above and below, then an ordered list in `--text-xs`, `--text-secondary`, `--leading-small`. The items come from the body's footnote nodes (at most 100, each plain text of at most 1000 characters). The section is hidden when the item has no footnotes. A footnote node (§14.2.2) is a superscript link to its note, numbered by node order. Each item has a return arrow (`↩`) to its footnote link in the body. Citations are atomic MLA nodes (§14.2.1) |
| References | `h2.unnumbered` "References". Hanging-indent list: `--text-small`, `--text-secondary`, line height `1.6`, no bullets, `1.5rem` indent. Entries are the attached MLA sources, formatted in MLA style. A citation node links to its entry. Hidden when no source is linked |
| Empty state | "This essay is forthcoming." in `--text-muted`, centered |
| Listing page | A `journal-header` heading block, then `.card-grid.essays-card-grid` (at most `--measure-reading` wide). Each card shows a type badge |

### §9.5 Timeline View (`/evidence/timeline/`)

Header block (`h2` "Timeline" plus a description at most `--measure-reading` wide), then the era filter chips, then the canvas. The canvas is at least `600px` high. Dots, tooltips, zoom, chips, era headings and the detail panel are in §8.7.

### §9.6 Map View (`/evidence/maps/`)

An overview grid of map cards links to each map. Pins, zoom and tooltips are in §8.8.

### §9.7 Challenges (ranked lists)

Two ranked list pages (`popular-challenges.html`, `academic-challenges.html`) share one layout.

#### §9.7.1 List pages

| Part | Rule |
|---|---|
| Header | Page title, then a description in `--text-secondary` |
| Filter bar | Category filter chips (§8.9) |
| List | One column, at most `--measure-list` (800px), centered, paged (§8.17) |

Each row has:

| Part | Rule |
|---|---|
| Rank number | `2rem`, weight 300, `--text-muted`, right-aligned in a `2.5rem` column |
| Title | Link to the challenge, `--text-h3`, weight 600 |
| Summary | Rendered from the summary document or its plain-text shadow, `--text-small`, `--text-secondary`, cut at 3 lines |
| Footer | Response count ("3 responses") in `--text-xs`, `--text-muted`, and the category badge |
| Separator | A `1px solid var(--border)` rule under each row |

#### §9.7.2 Challenge detail page

Breadcrumbs, then a column at most `--measure-reading` wide. Title in `--text-h1`, category badge, optional picture, body (a document with figure, citation and identifier nodes, §14), then "References" as on essays (§9.4.4). Below, a "Responses" section (`h2`, `--text-h2`, `1px` rule above): one entry per response with a bold title link, the date and the author. Empty state: "This challenge is forthcoming."

### §9.8 Response Pages (journal article format)

Responses render exactly like Essays (§9.4), with these additions.

| Part | Rule |
|---|---|
| Challenge reference | A bar below the keywords, at most `--measure-reading` wide: "In response to:" (weight 600) and a `--link` link to the challenge. `--bg-surface-alt` fill, `1px solid var(--border)`, `--radius-sm`, `--space-sm --space-md` padding, `--text-small`. Margin below: `--space-xl` |
| Strength indicator | The label "Strength of response:" and 5 dots (`8px`; filled `--accent`, empty `--border`), `--text-xs`, `--text-muted`. The rating comes from the `strength` column on responses (a whole number from 1 to 5). The row is hidden when the column is empty. The dots carry `role="img"` and an `aria-label` such as "Strength of response: 3 of 5", because colour alone shows the value |
| Empty state | "This response is forthcoming." |

### §9.9 Historiography Pages (journal article format)

Detail pages render exactly like Essays (§9.4). The JSON-LD adds an `about` property for the subject.

| Part | Rule |
|---|---|
| Listing page | `debate/historiography/index.html`: the same pattern as the Essays listing. Each card carries a "Historiography" badge |
| Empty state | "This historiography article is forthcoming." |

### §9.10 Blog Posts

A looser, magazine-style layout. Schema type: `schema.org/BlogPosting`.

| Part | Rule |
|---|---|
| Header | Left-aligned. Title in serif `--text-h1` (`--text-h2` below `768px`), then the date in `--text-small`, `--text-secondary` |
| Reading column | `--measure-reading-wide` (720px), centered |
| Section headings | `h2` and `h3`, serif, not numbered. `h2` margin top `--space-xl`; `h3` margin top `--space-lg` |
| Body text | `1rem`, `--leading-long`, `--text-primary` |
| Pull quotes | A pull-quote block (§14.1.2): centered, `--text-pull-quote`, italic, `--accent`, a `--quote-rule-width` solid `--accent` rule above and below, padding `--space-md`, margin `--space-xl --space-md`. The same in every body type (`components/quotes.css`), as the editor preview shows |
| Citations | An MLA node shows as `(Author)`, not a superscript. No footnotes |
| Bibliography | `h2.unnumbered` "Bibliography", ordered list in the `.journal-references` style (same as Essay References). Hidden when no source is linked |
| Empty state | "This post is coming soon." |

### §9.11 News & Blog Landing (`news-and-blog/index.html`)

- `h2` "News & Blog".
- Two sections, News first, then Blog. Each section heading (`--text-h3`, weight 600, `1px` rule below) links to that section's full feed. The heading turns `--accent` on hover.
- News shows the 5 latest articles. Blog shows the 3 latest posts. Both use the News & Blog Row Layout (§8.4).
- Loading shows a spinner. A failed load shows an error message with a "Try again" button.

### §9.12 News Articles

News articles are curated external links. The `[slug].html` page shows the article's details and sends the reader to the original source. It is not a reading page. It has no footnotes, no bibliography and no journal formatting.

| Part | Rule |
|---|---|
| Layout | One column, `--measure-narrow` (760px), centered |
| Header | `← Back to News & Blog` link above. Title in serif `--text-h1` (`--text-h2` below `768px`). Meta line below: author, publisher and date, `--text-small`, `--text-muted` |
| Source link (the main action) | A bar with `--bg-surface-alt` fill, `1px solid var(--border)`, `--radius-sm`, `--space-md --space-lg` padding. It holds the label "Read the full article:" and a link with the source name and a Feather `external-link` icon. The link opens in a new tab |
| Summary | Body text in `--text-secondary`. Hidden when empty |
| Keywords | Content Badge row (§8.6). Hidden when empty |

### §9.13 Wikipedia Ranked List

A single ranked list page (`debate/wikipedia.html`) of Wikipedia articles about Jesus, ordered by reliability score.

| Part | Rule |
|---|---|
| Page header | `h2` "Wikipedia Rankings", then one line "Scores last updated: <date>" (`.wikipedia-revised-line`, `--text-xs`, italic, `--text-muted`). The date is the newest `scored_at` across the articles, which is when the scoring data last changed on this site. It is not a Wikipedia revision date. The line is hidden when no article has a date. A paragraph follows |
| Column header row | `RANK \| ARTICLE \| SIGNALS \| SCORE`, uppercase, `--text-2xs`, weight 500, `--text-muted`, `1px solid var(--border-strong)` underline. It shows from `768px` and is `aria-hidden`. It sits outside the `<ol>` and shares the row's columns |
| Ranked list | `<ol>` at most `--measure-list-wide` (1100px), centered. Each row is a five-column grid with `--space-lg` gaps and a `1px solid var(--border)` rule below |
| Paging | Standard (§8.17) |
| Filter bar | None: all articles are alike |

Each row holds:

| Part | Rule |
|---|---|
| Rank number | `--wikipedia-rank-number-size` (2rem), weight 300, `--text-muted`, right-aligned. The column is `--wikipedia-rank-col` (2.5rem), or `--wikipedia-rank-col-sm` (1.5rem) below `1024px` |
| Article title | `--text-h3`, weight 600, `--text-primary`. It links to the Wikipedia article in a new tab, with a 14px Feather `external-link` icon |
| Signal grid, score panel and copy button | §9.14, for scored articles |
| Below `768px` | The row has two lines. The rank spans both. The title is on top. The grid, score and copy button sit below |

### §9.14 Wikipedia Grid Details

The visual spec for the 5×5 signal grid. The tooltip motion is in §6.2. How the page, script and style sheet must agree is in `setup/ARCHITECTURE/wikipedia-quality-grid.md`.

#### §9.14.1 Layout

- Always 5 columns, at every viewport. Only cell and gap size change.
- **Cell order** follows the signal dictionary, row by row. The grid reads as a gradient: top-left cells earn score, bottom-right cells lose it.
- All 25 cells render for every scored article. A signal that did not fire shows as an empty cell, not a missing one.
- Cell: `--radius-sm`, `--text-2xs`, tabular numbers, `--bg-surface-alt` fill. A focused cell gets a `2px solid var(--text-primary)` outline.

| Viewport | Cell size | Gap |
|---|---|---|
| From `768px` | `--grid-cell-size` (26px) | `--grid-cell-gap` (3px) |
| Below `768px` | `--grid-cell-size-sm` (22px) | `--grid-cell-gap-sm` (2px) |

#### §9.14.2 Cell colours

A positive cell that fired shows its contribution number in one of four blue tiers. The tier comes from the fulfilment ratio `|contribution| / |cap|`:

| Tier | Token | Ratio |
|---|---|---|
| 1 | `--grid-blue-1` | below 0.30 |
| 2 | `--grid-blue-2` | 0.30 to 0.59 |
| 3 | `--grid-blue-3` | 0.60 to 0.94 |
| 4 | `--grid-blue-4`, bold | 0.95 and above |

| Cell state | Look |
|---|---|
| Positive, fired | Contribution number in a blue tier (above) |
| Negative, fired | `--error` text, bold, with its minus sign. One treatment at every size |
| Empty (contribution 0) | `--bg-surface` fill with a `1px solid var(--border)` outline, no number |

**Tooltip**: on a cell, `"<signal name>: <contribution>"` or `"<signal name>: not scored"`. On the score panel, `"Document score: <net score>"`. The tooltip is a `--text-primary` box with `--bg-primary` text, `--text-2xs`, `--shadow-md`. It shows on pointer devices only. The same text is each cell's `aria-label`.

#### §9.14.3 Score panel

`.wikipedia-score-panel` sits right of the grid. It shows `net_score` in a solid band with white text, weight 600. No suffix and no "/100".

| Net score | Band colour |
|---|---|
| 50 and above | `--success` |
| 25 to 49 | `--warning` |
| 24 and below | `--error` |

#### §9.14.4 Copy button

A ghost button, `--signal-btn-size` (34px) square, right of the score panel. It copies a plain-text summary of that article. The summary lists the title and score, each scored signal with its contribution, and the signals that did not score. It ends with the net score against the highest possible score, and a source line. The exact layout is in `wikipedia.js`. A failed copy shows an error toast. After a copy, the icon turns into a check in `--success` for 1.5 seconds.

#### §9.14.5 Accessibility

- The grid has `role="table"` and each cell `role="gridcell"` with an `aria-label`.
- `Tab` enters a grid once. The arrow keys move between its cells.

### §9.15 Resources Lists

Curated lists, one page per category (parables, people, sites and others). Manuscripts, Sites and the witness lists have their own entry variants: see below.

| Part | Rule |
|---|---|
| Landing page | `resources/index.html`: `h2` "Resources", a description, then a card grid (`.card-grid`, §8.2). Each card has a title and a one-sentence description and links to that category's page (`/resources/<key>.html`) |
| Category pages | Category title and a short description. There is no chip row. The landing page navigates between categories |
| Sections | A list can hold subheadings that group items. Each subheading is an `h3` (`--text-h3`, weight 600) above its own numbered list. Numbering restarts at 1 under each subheading. Items before the first subheading form an unlabelled section. Sections are `--space-2xl` apart |
| List | Ordered list, at most `--measure-list` (800px), centered |
| Paging | Standard (§8.17) |

Each list item:

| Part | Rule |
|---|---|
| Number | `2rem`, weight 300, `--text-muted`, right-aligned in a `2.5rem` column (same as challenge ranks) |
| Title | `--text-body`, weight 500, `--text-primary`. It links to the resource when it has a URL |
| Verse | After the title, the primary verse in parentheses, linked to its ESV passage. Only on the OT predictions list, a small `→` (`--text-muted`, `--text-small`) follows, then the secondary verse in parentheses, also linked. A row with no primary verse shows no verse |
| Description | `--text-small`, `--text-secondary`, cut at 3 lines |
| Separator | A `1px solid var(--border)` rule under each item |

**Site entry variant** (`/resources/sites.html`, rendered by `frontend/assets/js/sites.js` from `GET /sites`). Entries are in title order, in the item shape above. Each has the name, linked to its site page, then the location, periods and finds, then the official numbers. A sentence filter (§8.20) sits above the list.

**Witness entry variant** (`/resources/internal-witnesses.html` and `external-witnesses.html`). Entries are oldest first, undated last, in the item shape above. After the number comes the picture as an `80px` thumbnail when there is one, linked to the witness page. The code sits above the title (`.resource-code`, `--text-small`, `--text-secondary`). The title links to the witness page, and the description is the author and date joined by ` · `.

**Witness page** (`/resources/witnesses/<slug>`). A column at most `--measure-reading-wide` wide: code, title, picture with its credit, the facts that are filled, body, footnotes, then "Bibliography". It prints as an article, like a blog post (§9.10).

**World event entry variant** (`/resources/world-events.html`). The item shape and order of the witness variant above. The title links to the world event page, and the description is the date and location joined by ` · `.

**World event page** (`/resources/world-events/<slug>`). The witness page above, with the location among its facts and these parts.

| Part | Rule |
|---|---|
| Globe | Only when the event has a position. A `--globe-size` circle at the inline end beside the facts, and centred above them on a phone. No buttons and no caption. Drag or arrow keys turn it |
| Globe marks | Jerusalem is a diamond with no caption. The event is drawn on top: a dot and ring for one place, a shaded circle for a region |
| Read more | A fact under "Date" that opens in a new tab. It names Encyclopaedia Britannica, Encyclopedia.com, Wikipedia or else the host |

**Manuscript entry variant** (`/resources/manuscripts.html`, rendered by `frontend/assets/js/manuscripts.js` from `GET /manuscripts`, never by the generic list renderer). Entries are chronological, oldest to newest, with undated manuscripts last; there are no subheadings and no manual order. Each entry has three text lines: the name, then the technical name with the date and location, then the description. Each entry is an `li` with `id="manuscript-<id>"` in the item shape above (`.resource-item`, number column, `--measure-list`, `1px solid var(--border)` separator), and ordinal numbering continues across batches.

| Part | Rule |
|---|---|
| Name | The first line, in `.resource-title`: the common name, or the technical name when there is no common name |
| Technical name, date and location | The second line, in `.manuscript-meta`: the technical name when it differs from the common name, then `GA` and the Gregory-Aland number (a link to its register) when stored, then `date_display` and the location, joined by ` · `. Location is where the manuscript is held now, written `(Thing, City, Country)` in that order where known, always in brackets, capitalised, in English; an unknown part is omitted, never guessed. A missing location is omitted with no dangling separator, and a missing date says `Date unknown`; both are plain text, never colour alone |
| Description | The third line, when present |
| Webpage links | Labelled external links in a row, `target="_blank"` with `rel="noopener noreferrer"`, `http:`/`https:` only |
| Entry clicks | The entry itself is not clickable, and has no hover fill. The GA number and each labelled webpage link open their own target in a new tab |
| Anchor | Arriving at `#manuscript-<id>` opens the page that holds that entry, then scrolls it into view with a `:target` highlight and `scroll-margin-top` so the header does not hide it. An unknown, draft or deleted anchor stops after the last batch and shows a plain not-found notice above the list |

### §9.16 About Page

A warm information page with no article structure.

| Part | Rule |
|---|---|
| Layout | One column, `--measure-list` (800px), centered, `--space-2xl --space-md` padding, directly on `--bg-primary` |
| Title | Centered, serif, `--text-h1`, weight 700. No byline, abstract or date |
| Portrait (optional) | Centered `200px` circle, `2px solid var(--border)`, cropped to fill, `--space-lg` below |
| Prose sections | `h2` in `--font-heading`, `--text-h2`. Text in `--text-body`, `--text-secondary`, `--leading-body`. Paragraphs are `--paragraph-gap` apart; sections are `--space-2xl` apart |
| Contents list | `.about-contents`, directly under the intro paragraph: a small bulleted list (`--text-small`) with one link to each prose section that has an `h2`, in page order. Guide test: `api/tests/guide-style-content-patterns.test.js` |
| Contact row | Ghost buttons (§8.1) for email and external links, centered, wrapping, `--space-2xl` above |

### §9.17 Arbor Diagram

| Part | Rule |
|---|---|
| Canvas | `--bg-primary` with a dot grid (`24px` spacing, `--border` dots, `1px`), `min-height: 600px` |
| Node | `--bg-surface`, `1px solid var(--border)`, `--radius-md`, `--space-sm --space-md` padding, `--shadow-card`. At most `200px` wide, at least `80px` high, centered text. It shows the evidence **title** (`--text-h4`, weight 600, `--text-primary`) and the **primary verse** below it (`--text-small`, italic, `--text-muted`) |
| Edges | Behind the nodes, `1.5px`, `--border-strong`, round caps |
| Branch heading | Beside the top node of each branch, on its left. Lettered like the sea names on the Roman Empire map: italic capitals, `--text-h3`, the `--arbor-heading-*` font, ink, halo and tracking. The halo is left out in print |
| Branch sub-heading | Heads its column, between the top card and the cards, and hides the link behind it. Italic, `--text-body`, `--arbor-subheading-ink` and `--arbor-subheading-tracking`, with the heading's font and halo |
| Hover | On a node: `--shadow-card-hover` and `scale(1.02)`. After 300ms a tooltip shows title, verse and description |
| Click | Opens the evidence page |
| Zoom | Three icon buttons (zoom out, Back to start, zoom in) in the footer middle (§5.2). Range `0.05×` to `1.0×`, step `1.25×` about the middle of the view. Drag or wheel to pan; pinch or Ctrl/Cmd wheel to zoom; Back to start centres the root node near the top, which is also the opening view. These bounds differ from the Timeline's (`0.3×`–`3.0×`) |
| Mobile (<768px) | The same diagram in a `70svh` box (`--diagram-viewport-height`), with Back to start in the footer |
| Diagrams switch | A View Switch (§8.23) above the heading: Arbor, current, and TBC as text. The menu item and the last crumb read Diagrams |

Node types:

| Type | Node | Edge |
|---|---|---|
| Root | `2px solid var(--accent)` border, `--bg-surface-alt` fill | Root-to-child edges: `2px`, `--accent` |
| Supports / leads_to | The standard node | The standard edge |
| Related | Dashed `--border-strong` border | Dashed (`6 4`) |

### §9.18 Verse & Code Blocks

| Class | Look |
|---|---|
| `.verse-block` | Monospace, `--text-small`, `--bg-surface-alt` fill, `1px solid var(--border)` border, `3px solid var(--accent-gold)` left border, `--radius-md`, padding `0.75rem 1rem`, margin `--space-lg 0` |
| `.verse-block--subtle` | Transparent, no border, `2px solid var(--border)` left border, `--text-secondary`, padding `0.5rem 0.75rem` |
| `.code-block` | The verse block with `--text-secondary` text and wrapped lines. No line numbers |
| `.verse-ref` | Inline reference: monospace, `--text-small`, weight 600, small caps |

### §9.19 Images

Each image on the site is one of these kinds. There is no per-page image styling. A new kind of image is a design question, not a new CSS file.

| Pattern | Markup and where it is built | Size on the tag | Loading | Alt text |
| :--- | :--- | :--- | :--- | :--- |
| Content figure | `<figure>` + `<figcaption>`. Detail pages get it from figure nodes (`rich-text.js`) and `evidence-detail.js`. `about.html` writes it by hand | `width` and `height` (for a figure node, from its `size` by `figureTagSize()`, else 720 by 480, and never wider than the stored picture; the stored size for the primary picture of an evidence page, with a 720 px `srcset` copy; the real size on `about.html`). CSS keeps the real shape | `loading="lazy"`, except the primary evidence picture (`fetchpriority="high"`) | From stored data |
| Hero figure | The first image on the home page. A hand-written `<figure>` that holds a `<picture>`: AVIF `<source>` files at 480, 768 and 1024 wide, and a JPEG fallback `<img>` | 1024 by 572, the size of the JPEG | Eager with `fetchpriority="high"`, because it is above the fold. A `<link rel="preload">` in `<head>` starts the fetch | Hand-written |
| Challenge picture | A `<figure>` that `challenge-detail.js` builds, with caption then credit | The registered width and height, joined from the picture registry; the standard 720 by 480 box where no size is registered | `loading="lazy"` | From the stored `challenge_picture_alt` |
| List thumbnail, `news-blog-row` | Built with `createElement` in `news-and-blog.js`, `blog-list.js` and `news-list.js`, as `.news-blog-row-thumb`, with a `.news-blog-row-thumb--empty` placeholder div where none is set. The blog list alone falls back to the legacy hero image | 80 by 80, matching `news-and-blog.css` | `loading="lazy"` | `alt=""` |
| List thumbnail, card | `renderCard` in `utils/templates.js` for essay, response and historiography cards, as `.card-thumbnail`, with a `.card-thumbnail--empty` placeholder div where none is set | 80 by 80, matching `cards.css` | `loading="lazy"` | `alt=""` |
| List thumbnail, with `data-src` | A string template in `evidence-list.js` and `search.js`, with a placeholder div in the same box where none is set | 64 by 64, matching the row CSS | `data-src`, swapped to `src` by `initLazyLoad()` | `alt=""` |
| Map background | One `<img id="map-image">` in each map page. `renderRegion()` in `maps-render.js` fills in `src` and `alt` from the map record | None. `.map-image` is `width: 100%; height: auto` | `loading="lazy"` | Set by `renderRegion()` |
| Footer mark | The 20 by 20 site mark in the page footer | `width` and `height` | Eager | `alt=""` |

`api/tests/guide-style-content-patterns.test.js` checks the kinds, sizes and placeholder empty states in this section.

These are not images in this sense: interface icons come from the SVG sprite, the arbor and timeline drawings are SVG, and the arbor and timeline backgrounds are CSS gradients.

### §9.20 Evidence Site Map (`evidence/index.html`)

| Part | Rule |
|---|---|
| Trunk | One line down the left, with a numbered round marker for each era. The era name is the Timeline's, an `h2` at `--text-h4` |
| Branches | Kind names are `h3`, uppercase, `--text-xs`, `--text-muted`. Four columns from 768px, the first row joined by one line; below that an indented tree |
| Records | Plain links, two shown in each branch |
| More button | `+ N more` shows the rest in place and reads `− Show less`. `36px` tall, muted text |
| Surface | No cards, fills or shadows: `--border` and `--border-strong` lines only |
