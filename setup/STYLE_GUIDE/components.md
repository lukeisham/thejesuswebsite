# Components

_Part of the [Style Guide](INDEX.md) — §8: core components._

Look up how each shared component should look and behave before you build or change one. You leave with its parts, states and tokens, so the public site and the admin editors match.

---

## §8 Core Components

The frontend and the admin keep separate stylesheets (D-017). Where a component exists in both, each side writes the same look in its own tokens.

| § | Component | § | Component |
|---|---|---|---|
| 8.1 | Buttons | 8.10 | Filter Chips |
| 8.2 | Cards | 8.11 | Detail Panel |
| 8.3 | Pictures / Figures | 8.12 | Tables |
| 8.4 | News & Blog Row Layout | 8.13 | Forms |
| 8.5 | Evidence List Row | 8.14 | Status Badges |
| 8.6 | Content Badges | 8.15 | Breadcrumbs |
| 8.7 | Timeline | 8.16 | Breakout / Side Content |
| 8.8 | Map | 8.17 | Paged Lists |
| 8.9 | Filters | 8.18 | Toasts / Notifications |
| 8.19 | Rich-text editor and body parts | 8.20 | Sentence Filter |
| 8.21 | Slides | 8.22 | AI line and washes |
| 8.23 | View Switch | | |

### §8.1 Buttons

| Variant | Look | Hover |
|---|---|---|
| Primary | `--accent` background, white text, `--shadow-sm` | `--link-hover` background, `--shadow-md` |
| Secondary | Transparent, `1px solid var(--accent)`, `--accent` text | `--bg-surface-alt` background |
| Ghost | Transparent, `--text-secondary` text | Underline and `--link-hover` text |

| Size | Padding | Font size | Min height |
|---|---|---|---|
| sm | `0.375rem 0.75rem` | `--text-xs` | `36px` |
| md (default) | `--space-sm --space-md` | `--text-small` | `44px` |
| lg | `--space-md --space-lg` | `--text-body` | — |

- Hover lift: `translateY(-1px)` (ghost: none).
- Border-radius `4px`. Font-weight `500`.
- Disabled: `0.5` opacity, `not-allowed` cursor, no shadow, no lift.

### §8.2 Cards

- `--bg-surface` background, `--shadow-card`, `8px` radius, `1.5rem` padding.
- Hover: lift and `--shadow-card-hover` (§6.2).
- Optional top image (`.card-image-top`): the image runs edge to edge. The text sits below it with `1.5rem` padding.

### §8.3 Pictures / Figures

| Part | Rule |
|---|---|
| Image | `1px solid var(--border)` border and `4px` radius. Same look as form fields |
| Caption | `--space-sm` below the image, `--text-small`, upright, `--text-secondary`, in `.figure-caption`. The title of a work is italic, in `<cite>` |
| Credit | After the caption, in `.figure-credit`, `--text-small`, `--text-secondary`. Caption and credit are separate lines of meaning: neither stands in for the other, and neither stands in for the alt text |
| Alt text | Every content image carries its stored alt text; the caption never stands in for it. A decorative picture and a list thumbnail carry `alt=""` |
| Figure numbering | JS (`utils/figures.js`) prefixes each caption with a bold `Fig. N` in `.fig-number`. It counts every `<figure>` in one container. The count restarts per page, not per section. Paged lists number again on each batch |
| Markup | `<figure>` / `<figcaption>`. Every `<img>` needs an `alt` attribute, and a content image carries `width` and `height` so its box is reserved |
| Placement | In flow at the standard box `.figure-standard` (§8.3.1), or floated with `.figure-align-left` / `.figure-align-right`. There is no centre or full-width placement |
| List thumbnail | One standard row thumbnail per list kind (§9.19): the registry derivative in its fixed box with `alt=""`, and a placeholder div in the same box where no thumbnail is set, never an image with an empty `src` |
| Side-floated figures | `.figure-align-left` / `.figure-align-right`, from a figure node's `align` (§14.1.1). From `1024px` they float, `320px` wide at most (`--figure-float-width`), and leave the reading column only as far as the page has room beside it. Below `1024px` they are full width. In the two-column journal body (§9.4.2) they do not float: each spans both columns and keeps its side |
| Print | Caption `9pt` black. A figure never splits across pages. Side-floated figures become full-width blocks |

`api/tests/guide-style-components.test.js` checks the placement classes, the caption, credit and number classes, and the list-thumbnail boxes in this section.

#### §8.3.1 Standard figure box (`.figure-standard`)

A predictable display box for a figure's rendered size. The Evidence module uses it (§9.3).

| Part | Rule |
|---|---|
| Tokens | `--figure-standard-width: 720px`, `--figure-standard-height: 480px`, `--figure-mobile-max-height: 70vh` (`variables.css`) |
| The box | `720 × 480` maximum. A 3:2 landscape fills `720 × 480`. A 2:3 portrait is height-bound at `320 × 480`, so both orientations take a similar vertical space |
| Caption | The height cap applies to the picture, not the `<figure>`. The `<figcaption>` sits below the picture and is never clipped. The caption and credit are centred and can be wider than the picture, up to `720px`, so that each keeps to one line where the screen allows |
| Mobile (`≤767px`) | The width cap no longer matters, so portraits and squares get the `70vh` height cap. A tall picture never fills a whole phone screen |
| Full size | The primary evidence picture and the site picture link to the stored main copy (`.figure-full`) |
| Side-floats | Never combined. A figure is either a standard box or a side-floated figure, never both |
| Print | The box is screen-only. Printed figures are unconstrained, up to the page width |
| Upload bound | §11.2 |

`api/tests/guide-style-components.test.js` checks that the height cap is on the picture and the figure is not capped.

### §8.4 News & Blog Row Layout

The News & Blog landing page and both feed pages (News, Blog) share one row layout. Each row is a link, not a card.

| Part | Rule |
|---|---|
| Layout | Thumbnail left, text right, `--space-md` gap. The list is one column at every width, centered, `--measure-narrow` (760px) wide |
| Separator | `1px solid var(--border)` between rows. No border under the last row |
| Hover | `--bg-surface-alt` background tint. No lift, no shadow |
| Thumbnail | `80 × 80px`, cropped to fill (`object-fit: cover`), `--radius-sm`. With no image: `--bg-surface-alt` fill and a `1px dashed var(--border)` outline |
| Title | `--text-body`, weight 600 |
| Meta line | `--text-xs`, `--text-muted`, one line with an ellipsis. News: `Author · Publisher · Date`, publisher in italic. Blog: the date only |
| Excerpt (blog only) | `--text-small`, `--text-secondary`. Plain text from the post, at most 150 characters, cut at a word boundary and ended with `…`. Bold and italic from the post stay |
| Back link (feed pages) | `← Back to News & Blog`, `--text-small`, `--text-muted` |

### §8.5 Evidence List Row

The Evidence index is a list of rows, not cards.

| Part | Rule |
|---|---|
| Row | One link per row: thumbnail left, text right, `--space-md` gap, `--space-md` padding |
| Separator | `1px solid var(--border)`, including a line above the first row. Hover: `--bg-surface-alt` |
| Thumbnail | `64 × 64px` (`56px` below `768px`), cropped to fill, `--radius-sm`. With no image: `--bg-surface-alt` fill and a `1px dashed var(--border)` outline |
| Title | `--text-body`, weight 500 (`--text-small` below `768px`) |
| Primary verse | Below the title. Monospace, `--text-small`, `--text-muted` |

### §8.6 Content Badges (public-facing)

Labels for keywords, search result types and the timeline tooltip category. Distinct from admin Status Badges — see §8.14.1.

| Property | Rule |
|---|---|
| Display | `inline-flex`, items centered |
| Background | `--bg-surface-alt` |
| Border | `1px solid var(--border)` |
| Text | `--text-secondary`, `--text-2xs`, weight 500 |
| Border radius | `--radius-sm` |
| Padding | `2px 8px` |
| Case | No uppercase — show the value as stored |
| Hover | None. Badges are labels, not links |
| Era colour | None. Era tints belong to Filter Chips only |

**CSS `[hidden]` rule**: a component class that sets `display` to anything but `none` needs a matching `.component[hidden] { display: none; }`. Otherwise the class overrides the `hidden` attribute. Example: `badges.css`.

### §8.7 Timeline

One horizontal timeline on `/evidence/timeline/`, plus one page per era (`/evidence/timeline/<era>.html`, which starts with that era active). Every width shows the same diagram.

| Part | Rule |
|---|---|
| Canvas | `min-height: 600px`, `--bg-primary` with the Arbor dot grid (`24px` spacing, `--border` dots). The cursor is a grab hand |
| Spine | `2px` line, `--border-strong`, at vertical center |
| Era markers | `1px` vertical lines at each era boundary, `--border` at `0.6` opacity, no label (Era Headings carry the labels). Spine and markers keep their thickness at every zoom level and never go thinner than `1px` |
| Dots | `10px` marks with a `1px solid var(--bg-surface)` ring. The shape shows the category (below). Fill: the era token (`era--<kebab>` class); `--accent` when no era. Hover: `scale(1.3)` and a `4px` halo. Every dot of the same period glows with it |
| Labels | None. A dot has no title or leader line on the diagram; its name shows in the tooltip |
| Tooltip | After a 200ms hover: title, location, category badge, verse |
| Tokens | Sizes and layers come from `variables.css` (`--timeline-*`, `--z-timeline-*`). `--timeline-dot-size`, `--timeline-canvas-height` and `--timeline-container-min-height` equal numbers in the timeline scripts, and the admin editor repeats the dot, tooltip, grid and rule sizes in `timeline-tokens.css`. Both rules are in `setup/ARCHITECTURE/timeline.md` rows 13 and 14. The admin timeline files use `--admin-*` tokens for control height, panel width, focus ring, type sizes and layers |
| Detail panel | Click, or `Enter` / `Space` on a focused dot: §8.11 |
| Zoom | Three icon buttons in the footer middle (§5.2): zoom out, Back to start, zoom in. A phone shows only Back to start. Range `0.3×` to `3.0×`, step `1.25×` about the middle of the view. Drag with mouse, finger or pen to pan; pinch to zoom; a wheel over the diagram pans it up, down and sideways (Shift turns a vertical wheel sideways) and does not scroll the page, Ctrl/Cmd wheel zooms. Keys while the focus is in the diagram or on its footer buttons: arrows pan, `+`/`-` zoom, `0`/`Home` go back to the start. The middle of the view stays on the diagram. No scrollbar. On an era page, Back to start, `0` and `Home` return to that era |
| Placement | Each dot sits where the admin put it, at every zoom. A dot not yet placed waits in a column in the middle of its period |
| Wide periods | A period is `100px` wide, Pre-Incarnation `170px`, so that its era heading fits over its own bar, and Isaiah `380px`, to hold one column of dots for each chapter. One with more than 10 events is as wide as its columns of 10, `40px` apart, and no narrower than that. Only periods in or near the view hold dots; a keyboard focus pans the view to follow |
| Era chips | Filter Chips (§8.10) do two things at once. They fade dots outside the era to `0.15` opacity, and they move the view to center that era at `1.0×`. "All Eras" clears the fade and resets to `1.0×`, unpanned |
| Mobile (<768px) | The same diagram in a box that fills the screen above the footer, with Back to start in the footer. A swipe up or down on it scrolls the page, so the header moves away and back. A sideways drag pans and a pinch zooms and moves it. A chip click centres that era, as on a desktop |
| Empty state | "No events in this period." |
| Admin | The timeline editor (§13.2) uses the same look in admin tokens, on desktop only. A draft dot is faded |

**Dot shape** (timeline only). Colour shows the era, so a label or tooltip always carries the meaning too (WCAG):

| `gospel_category` | Shape |
|---|---|
| `miracles` | Diamond |
| `parables`, `sermons`, `aphorisms`, `discourses` | Square |
| `people`, `places` | White roundel (`--color-white` fill, `--color-black` ring) |
| `objects` | Triangle in the era colour |
| Any other | Circle |

Map pins keep their own look (§8.8). Category rules come after era rules (CSS-5).

#### §8.7.1 Era Headings

| Part | Rule |
|---|---|
| Element | `<h3 class="timeline-era-heading">` in a **band** at the top of the timeline canvas (`--timeline-heading-band-height`), outside the zoomed world, so the dots never sit under a heading. Uppercase, `letter-spacing: 0.08em`, `--timeline-heading-font-size`, weight 600, `--text-primary`, no pointer events. The era's date follows the name in `--text-muted`, normal weight |
| Dates | From `timeline-dates.js`. Each period caption has its date on a second line. A date hides where it does not fit; the name stays |
| Size | Fixed at every zoom level. The era colour is on a `--timeline-heading-bar-height` bar under the band that spans the era, not on the text (the era tints are too light to read as text) |
| Lanes | A heading takes the first of three lanes where it fits. A heading that is wider than its era, or that sits in a lower lane, gets a 2px leader line in the era colour down to its bar |
| Mobile (<768px) | The same band as a desktop |
| Print | Black |

### §8.8 Map

| Part | Rule |
|---|---|
| Overview | A grid of map cards, `repeat(auto-fill, minmax(280px, 1fr))`, gap `--card-gap`. One column below `768px` |
| Detail | The map image sits in a viewport with a `1px solid var(--border)` border, `--radius-md`, and a `--bg-surface-alt` fill |
| Pins | `16px` circle, `2px solid var(--bg-surface)` ring, no name on the screen (a printed map shows a name chip below each pin: `--text-2xs`, `1px` border, `--radius-sm`). The 44px touch target is for a finger only. Fill from the era token, people and places as white roundels with a black ring, objects muted (`maps-pins.css`). Hover: `scale(1.3)` and a `4px` halo |
| Zoom | Buttons zoom out, Back to start and zoom in, in the footer middle (§5.2), about the middle of the view; a phone shows only Back to start. A wheel over the picture pans it; Ctrl/Cmd wheel zooms. Keys while the focus is in the diagram or on its footer buttons: arrows pan, `+`/`-` zoom, `0`/`Home` go back to the start. Range `0.5×` to `3.0×`, step `1.25×`. Back to start returns to the opening view (a zoom page opens zoomed on the middle). Drag or pinch the picture and pins together; the middle of the view stays on the picture |
| Tooltip | After a 200ms mouse hover, as on the timeline: the record's title. It sits beside the pointer in window coordinates, flips at the right and bottom edge, and never leaves the window; the same on every map page. A tap shows none |
| Click a pin | Opens the evidence page in a new tab |

### §8.9 Filters

- The filter bar (`.filter-bar`) sits below the page heading. Chips are grouped: a lead chip (`.filter-group__lead`, `▸` closed, `▾` open) shows its group, and a closed group with a chosen chip keeps the accent colour. The "Filters" button, `36px` high, opens or closes every group. Below `768px`, the chips of an open group take the full width, under the "Filters" button and the lead chip.
- The Evidence list has an "All" chip, which clears the filter, and the groups Maps (`map_location`), Gospel Category (`gospel_category`) and Era (`timeline_era`).
- The URL query holds the active filter, so a filtered view can be shared.
- The Search page adds a Record Type group before those three (§10.1).

### §8.10 Filter Chips

Used on the frontend and in the admin to filter lists by category, type or era. Distinct from Content Badges: chips are interactive; badges are static labels.

| Property | Frontend | Admin |
|---|---|---|
| Display | `inline-flex`, items centered, `white-space: nowrap` | same |
| Padding | `0.375rem 0.75rem` | `var(--space-xs) var(--space-sm)` = `4px 8px` |
| Font size | `--text-xs` (`0.8125rem`) | `11px` |
| Font weight | `500`; `600` when active | same |
| Border radius | `999px` (pill) | `999px` (pill) |
| Min height | `36px` | `32px` |
| Border | `1px solid` the neutral border token; the accent colour when active | same |

| State | Look |
|---|---|
| Hover | Background shifts to the surface-alt token (`--duration-fast`) |
| Active | Surface-alt background, accent border and text, weight `600` |
| Focus-visible | `2px solid` accent outline, `2px` offset |

**Era colour** (timeline era chips, both systems):

- Inactive: `3px` left border in the matching `--era-*` token. The rest of the chip stays neutral.
- Active: the whole chip fills with the era token, and the border takes the same colour.
- The `.era--<kebab-era>` class sits next to `.filter-chip` (frontend) / `.admin-timeline-era-filter__chip` (admin). Label text still carries the meaning (WCAG).
- Each system has its own stylesheet (`filters/filter-chips.css`, `admin-diagrams/timeline-era-filter.css`) because the two systems stay separate (D-017).

### §8.11 Detail Panel

The only public overlay. The Timeline uses it.

| Part | Rule |
|---|---|
| Position | Fixed to the bottom-right, `--space-lg` from the edges. `320px` wide (`100vw − --space-2xl` at most). Below `768px` it spans the width with `--space-sm` insets |
| Look | `--bg-surface`, `1px solid var(--border)`, `--radius-md`, `--shadow-card-hover`, `--space-lg` padding |
| Content | Title (`--text-h4`), location, verse (monospace), "View Details" link, ghost close button |
| Closing | The close button, a click outside, `Esc`, or an era chip click. Focus returns to the dot that opened it |

### §8.12 Tables

| Kind | Look |
|---|---|
| Body tables (`.content-table`, from document table blocks, §9.1) | `1px solid var(--border)` cell borders, `--space-xs --space-sm` cell padding, top-aligned text. Header cells: `--bg-surface-alt` fill, weight 600, `2px solid var(--border-strong)` underline. Below `768px` the table scrolls sideways and each cell is at least `120px` wide. In print the borders are solid black |
| Data tables (`.table`, `components/tables.css`) | Sticky header, even rows tinted `--bg-surface-alt`, row hover tint. With `.table-responsive`, rows become stacked cards below `768px`. No public page uses `.table` today |

### §8.13 Forms

- The only public form control is the Search input (§10.1): `min-height: 56px`, `--text-h3` text, `2px solid var(--border)` border, `--radius-md`. Focus: `--accent` border plus a `2px --accent` ring. Placeholder: `--text-muted`.
- Everywhere else the global focus ring applies: `2px solid var(--accent)`, `2px` offset (`:focus-visible` in `reset.css`).
- Admin forms are in §13.1.

### §8.14 Status Badges (admin only — frontend only shows published content)

One shared colour scheme for every admin surface that shows publish state, including the Arbor holding-pen and canvas badges.

| Status | Background | Text |
|---|---|---|
| Published | `rgba(40, 167, 69, 0.12)` | `--admin-success` |
| Draft | `--admin-draft-bg` | `--admin-draft-color` |

- Font size `--text-xs`. Weight `600`. Radius `6px`. Padding `2px 8px`. No uppercase.
- Classes: `.admin-badge--*` (tables), `.admin-arbor-pen__badge--*` (holding pen).

#### §8.14.1 Chip Type Classification

All four chip and badge variants at a glance. Admin `--admin-text-xs` is `11px`; admin `--admin-text-small` is `12px`. `api/tests/guide-style-foundations.test.js` checks both.

| Type | Font-size | Padding | Radius | Font-weight | Frontend selector | Admin selector |
|---|---|---|---|---|---|---|
| Content badge | `--text-2xs` (`0.75rem`) | `2px 8px` | `4px` | `500` | `.badge` | — (frontend-only) |
| Filter chip | `--text-xs` | `0.375rem 0.75rem` (frontend) / `4px 8px` (admin) | `999px` (pill) | `500` / `600` active | `.filter-chip` | `.admin-timeline-era-filter__chip` |
| Pen / holding chip | `--text-small` | `4px 8px` | `4px` | — | — (admin-only) | `.admin-arbor-pen__chip`, `.holding-pen__chip`, `.admin-resources-pen__chip` |
| Status badge | `--text-xs` | `2px 8px` | `6px` | `600` | — (admin-only) | `.admin-badge--*`, `.admin-arbor-pen__badge--*` |

### §8.15 Breadcrumbs

On record detail pages (evidence, site, witness, apologetic, world event, essay, response, historiography, blog, challenge, collection), every Evidence, Resources and Collections page, and the essay and response list pages. The trail runs `Home / Section / Page title`, with a middle step for a sub-section (`Home / Evidence / Timeline / Passion Week`). Checked by `api/tests/guide-style-components.test.js`.

| Part | Rule |
|---|---|
| Size and spacing | Font size `--text-small` (`--text-xs` below `768px`). Padding `--space-md 0`. Items wrap |
| Ancestors | `--text-muted`, no underline. Hover: `--link-hover` and underline |
| Current page | `--text-primary` |
| Separator | `/` in `--text-muted`, margin `0 --space-sm` |

### §8.16 Breakout / Side Content

Supplementary information inside long-form content.

| Part | Rule |
|---|---|
| Background | `--bg-surface-alt` |
| Left border | `3px solid var(--accent-gold)` |
| Border radius | `--radius-sm` |
| Padding | `var(--space-md) var(--space-lg)` |
| Margin | `var(--space-lg) 0` |
| Title | `--text-h4`, weight 600, `--accent` |
| Body text | `--text-body`, `--text-secondary` |
| Collapsible variant | Right-aligned chevron that turns 180° when open. The body expands over `--duration-base` |
| Print | No background; left border `3px solid var(--border-strong)` |

### §8.17 Paged Lists

Used on every public list: Evidence, Essays, Responses, Historiography, Challenges, Blog, News, Resources, Sites, Places, Map Labels, Manuscripts and Wikipedia.

- A page shows 25 rows. Centered links below them open the pages beside it: "Previous 25" above "Next 25". The first page has no "Previous 25", and the last has no "Next 25".
- The page number is in the address as `?page=`. Back returns to the earlier page.
- Ordinal numbers continue from page to page.
- A single centered spinner shows while loading.
- A sentence search or filter covers the whole list and returns to the first page.
- Print gives the whole list.

### §8.18 Toasts / Notifications

| Property | Rule |
|---|---|
| Position | Bottom-center, `24px` above the bottom edge |
| Width | `min(360px, calc(100vw - 2rem))` |
| Stacking | New toasts appear above older ones. Three show at once; further toasts wait in a queue until a slot frees |
| Animation | §6.2 |
| Manual dismiss | An `x` button (Feather `x` icon) on every toast |
| Look | `--shadow-toast`, `--radius-md`, padding `var(--space-md) var(--space-lg)` |

Each variant has a `4px` left border on a `--bg-surface` background:

| Variant | Border | Auto-dismiss |
|---|---|---|
| Success | `--success` | 4 seconds |
| Info (default) | `--info` | 4 seconds |
| Warning | `--warning` | 7 seconds |
| Error | `--error` | Stays until closed |

#### §8.18.1 Error details and Copy

So that a reader can report an error in one click. Every error toast has a Copy button and stays until it is closed. Copy puts the message, any details, the page, the time and recent failed requests on the clipboard, then the button reads "Copied". `showToast(message, "error", { details })` also shows the details under the message in `--font-mono` and `--text-muted`. When three toasts are open, a new one replaces the oldest toast that does not time out. Position, width and stacking are the same as for every toast.

### §8.19 Rich-text editor and body parts

| Part | Rule |
|---|---|
| Pull quote | `.pull-quote` aside, styled the same in every body type (§9.10), in `components/quotes.css`; centred and kept in print (§12.2) |
| Inline citation | Superscript bibliography link, or parenthetical `(Author)` on blog posts; identifier badges per §8.6 and §14.2.3. Legible in print without colour or links |
| Highlight | `.text-highlight` where a document carries the mark; only the witness text editors have a button for it, and it prints without its background |
| Editor surface | `.rich-text-editor` in admin tokens: house toolbar, atomic node chips, table controls, broken-citation state and phone layout, 44px targets and visible `:focus-visible` |
| Vendored CSS | The editor library stylesheet is vendored, exempt from the house token and specificity rules, and never edited. House override CSS follows those rules and loads after it on editor pages only (§13.3) |

### §8.20 Sentence Filter

A filter made of select menus reads as one sentence, for example "Show me places on a map of Galilee". The Places, Map Labels, Manuscripts and Sites lists use it (`pages/places.css`).

| Part | Rule |
|---|---|
| Words | Plain text at `--text-pull-quote`, sentence case, baselines aligned |
| Select menu | `--font-heading` in `--accent`, no box, a `--focus-ring-width` underline in `--accent-gold`, a drawn arrow, `2.75rem` high |
| Open list | The system list of the device |
| Text input | The same underline, without the arrow |
| Hover | `--bg-surface-alt` background |
| Accessible name | Each control has a `<label>`. A short visible word can add `.sr-only` words |
| Small screens | The sentence wraps between phrases |

### §8.21 Slides

A slide collection shows one work at a time (`pages/slides.css`).

| Part | Rule |
|---|---|
| Slide | `16 / 9`, `--bg-surface`, `1px solid var(--border)`, `--radius-md`, `--shadow-card`. Two equal halves: picture left, text right |
| Picture | Whole, never cropped, on `--bg-surface-alt` |
| Text | Title (`--text-h2`), artist and date, medium, a `2px` `--accent-gold` rule, the linked record with its verses, then the credit (`--text-2xs`) at the bottom |
| Controls | Previous and Next (Secondary buttons, §8.1) with "3 of 17" between them. They wrap at both ends |
| Download | A Primary button under the page note |
| Below `768px` | The picture sits above the text, at most `70vh` high |
| Print | Every slide prints. The buttons do not |

### §8.22 AI line and washes

Five words say which kinds of AI help a record had (`components/ai-highlight.css`).

| Part | Rule |
|---|---|
| Line | Plain italic words, above the Created and Last updated line |
| Word | No border, box or button shape. `--text-muted` when unused |
| Used word | Bold, `--text-primary`, pointer, visible `:focus-visible` |
| Wash | The word and the AI parts of the page take one colour of §1.9, one at a time |
| Picture | The wash lies over the picture as a tinted layer |
| Print | No line and no wash |
| About page | The same line for the site as a whole, left aligned with the text, under the paragraph on AI help |

### §8.23 View Switch

Text links between the views of one section (`components/view-switch.css`), under the breadcrumbs. Guide test: `api/tests/guide-style-components.test.js`.

| Part | Rule |
|---|---|
| Block | A `<nav class="view-switch">` with an `aria-label`, on each page that is one of the views |
| Links | `--text-secondary`, `--touch-target` high, no underline until hover |
| Current | One link with `aria-current="page"`: `--accent` and underlined, so colour is not the only signal |
| Separator | A `--text-muted` `·`, hidden from screen readers |
| Not built yet | Plain `--text-muted` text, never a link (`.view-switch__item--unbuilt`) |
| Print | Not printed |
