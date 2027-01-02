# Foundations

_Part of the [Style Guide](INDEX.md) — §1–5, §7: color palette, typography, layout & spacing, responsive breakpoints, navigation, icon system._

Look up the colour, type, spacing, breakpoint and icon tokens before you style anything. You leave knowing which named value to use, so no stylesheet needs a literal.

---

## §1 Color Palette

Source of truth for the values: `frontend/assets/css/base/variables.css`. Admin values: `admin/assets/css/admin-base/variables.css`.

### §1.1 Surfaces and text

| Token | Value | Use |
|---|---|---|
| `--bg-primary` | `#F8F5F0` | Page background (warm off-white, parchment) |
| `--bg-surface` | `#FFFFFF` | Cards and panels |
| `--bg-surface-alt` | `#F1EDE4` | Hover tint, table headers, abstract and breakout blocks |
| `--text-primary` | `#2C2522` | Body text (dark charcoal-brown) |
| `--text-secondary` | `#5C524A` | Supporting text |
| `--text-muted` | `#7A7066` | Meta lines, placeholders, disabled icons |
| `--border` | `#D4C9B8` | Dividers and component borders |
| `--border-strong` | `#B8A48A` | Timeline spine, Arbor edges, table header underline |

### §1.2 Accent and links

| Token | Value | Use |
|---|---|---|
| `--accent` | `#5C4033` | Primary buttons, active states, focus ring (warm brown) |
| `--accent-light` | `#8B5A2B` | Block-quote rule |
| `--accent-gold` | `#B8976A` | Subtle highlights: breakout and verse rules, search `<mark>` |
| `--link` | `#5C4033` | Link text |
| `--link-hover` | `#3D2B1F` | Link hover, primary button hover |

### §1.3 Status

| Token | Value | Use |
|---|---|---|
| `--success` | `#3D5A3D` | Success toast, high score band |
| `--warning` | `#8B6F3D` | Warning toast, middle score band |
| `--error` | `#8B3D3D` | Error toast, low score band, negative grid cell |
| `--info` | `#3D4F6B` | Info toast (default) |

### §1.4 Wikipedia grid blue ramp

All four derive from `--info`. The ratios are the contrast against `--bg-surface-alt`. Tier thresholds: §9.14.

| Token | Value | Contrast |
|---|---|---|
| `--grid-blue-1` | `#50617A` | 5.39:1 (dimmest) |
| `--grid-blue-2` | `#3D4F6B` (= `--info`) | 7.11:1 |
| `--grid-blue-3` | `#364760` | 8.07:1 |
| `--grid-blue-4` | `#314158` | 8.86:1 (boldest) |

### §1.5 Era tints

For timeline dots, map pins, era chips and era headings. A label always carries the meaning too.

| Token | Value |
|---|---|
| `--era-pre-incarnation` | `#C4ACD4` |
| `--era-old-testament` | `#D0BC94` |
| `--era-early-life` | `#A8C8B4` |
| `--era-life` | `#9CBCCC` |
| `--era-galilee-ministry` | `#9CCCC0` |
| `--era-judean-ministry` | `#D4A8A8` |
| `--era-passion-week` | `#D4A0A0` |
| `--era-post-passion` | `#D4C0A0` |

### §1.6 Fixed colors and shadows

A colour literal (`#hex`, `rgb()`, `rgba()`, `hsl()`, `hsla()`) appears only in the two `variables.css` files and the three diagram token files (D-057, D-080). `api/tests/guide-style-foundations.test.js` checks this.

| Token | Value | Use |
|---|---|---|
| `--color-white` | `#FFFFFF` | Roundel dots, text on dark fills |
| `--color-black` | `#000000` | Roundel rings, print |
| `--shadow-card` | `0 2px 8px rgba(0,0,0,0.08)` | Cards at rest |
| `--shadow-card-hover` | `0 4px 16px rgba(0,0,0,0.12)` | Card hover, detail panel |
| `--shadow-toast` | `0 4px 16px rgba(0,0,0,0.12)` | Toasts |
| `--shadow-sm`, `--shadow-md` | — | Button rest and hover, tooltips |

### §1.7 Admin panel

No `.css` file under `frontend/` contains `--admin-`, as a definition or a read (D-017). `api/tests/guide-style-foundations.test.js` checks this.

| Token | Value | Use |
|---|---|---|
| `--admin-bg` | `#F4F6F8` | Page background |
| `--admin-surface` | `#FFFFFF` | Cards, top bar |
| `--admin-border` | `#DDE1E7` | Dividers |
| `--admin-text-primary` | `#2C3340` | Body text |
| `--admin-text-secondary` | `#5A6472` | Supporting text |
| `--admin-accent` | `#3D5A78` | Accent (slate blue) |
| `--admin-accent-hover` | `#2C4A68` | Accent hover |
| `--admin-sidebar-bg` | `#2C3E50` | Sidebar fill |
| `--admin-sidebar-hover` | `#16213E` | Sidebar item hover |
| `--admin-sidebar-text` | `#ECF0F1` | Sidebar text |
| `--admin-sidebar-active` | `#3D5A78` | Active sidebar item |

### §1.8 Manuscript inks

The name colour on the Manuscripts page, one for each type. Faint `--manuscript-dust` specks lift off the name on hover (§6). The effect is barely noticeable by design. The name, the technical name or the description names the manuscript, so colour is never the only information.

| Token | Value | Use |
|---|---|---|
| `--manuscript-codex` | `#6A2E38` | Codex names |
| `--manuscript-dead-sea-scroll` | `#73521F` | Dead Sea Scroll names |
| `--manuscript-papyrus` | `#44603A` | Papyrus names |
| `--manuscript-commentary` | `#2F4D7A` | Commentary names |
| `--manuscript-scroll` | `#5E3A6E` | Names of other scrolls |
| `--manuscript-dust` | `#8C7B60` | The dust specks |
| `--dust-speck-size` | `0.6px` | Speck radius |
| `--dust-opacity` | `0.45` | Strongest the specks show |
| `--dust-drift-x`, `--dust-drift-y` | `14px`, `-5px` | How far the dust drifts |

### §1.9 AI washes

One muted colour for each kind of AI help. The public and admin `variables.css` hold the same values.

| Token | Colour | Kind |
|---|---|---|
| `--ai-brainstorming` | saffron | Brainstorming |
| `--ai-search` | indigo | Search |
| `--ai-analysis` | olive | Analysis |
| `--ai-generation` | terracotta | Generation |
| `--ai-spelling` | plum | Spelling & grammar |


---

## §2 Typography

### §2.1 Font stacks

Every `font-family` value is a `var(--…)` token or `inherit`, print blocks included. An `@font-face` block is the one place for a family name and a literal weight, because CSS allows no `var()` there. `api/tests/guide-style-foundations.test.js` checks this.

| Token | Used for | Stack |
|---|---|---|
| `--font-heading` | Headings and interface text: captions, diagrams, tables, card headings, menus, sidebars, footers, form controls | `"Marcellus", Optima, Candara, "Segoe UI", system-ui, sans-serif` |
| `--font-body` | Reading text: descriptions, essays, responses, blog posts, bylines | `"Source Serif 4", "Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif` |
| `--font-mono` | Verses, code | `ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace` |

| Web font | Files in `frontend/assets/fonts/` | Weights |
|---|---|---|
| Marcellus | `marcellus-latin*.woff2` | 400 only |
| Source Serif 4 | `source-serif-4-text-*.woff2`, upright and italic | 400 to 700 |

- The Source Serif 4 files have one optical size, `16`. A browser cannot change their letter shapes with the text size. This keeps each file about one third as large.
- Every `@font-face` sets `font-display: optional`. A first visit on a slow connection keeps the system stack, and later pages use the web font. `api/tests/guide-style-foundations.test.js` checks this.
- The site serves both fonts itself. `base/typography.css` declares them, and lists the interface elements that take `--font-heading`.
- The browser makes no false bold (`font-synthesis-weight: none`). Marcellus text stays at 400, whatever weight a rule asks for. Do not use weight as the only signal in it.
- Print rules use `--print-font` (§12).

### §2.2 Scale

| Token | Size | Weight | Line height |
|---|---|---|---|
| `--text-h1` | 2.25rem (36px) | 700 | 1.25 |
| `--text-h2` | 1.75rem (28px) | 600 | 1.3 |
| `--text-h3` | 1.375rem (22px) | 600 | 1.35 |
| `--text-h4` | 1.125rem (18px) | 600 | 1.4 |
| `--text-body` | 1rem (16px) | 400 | `--leading-body` 1.65 |
| `--text-small` | 0.875rem (14px) | 400 | `--leading-small` 1.5 |
| `--text-xs` | 0.8125rem (13px) | — | — |
| `--text-2xs` | 0.75rem (12px) | — | — |

### §2.3 Reading widths

| Token | Value | Used by |
|---|---|---|
| `--measure-reading` | 680px | Essay, response, historiography and challenge text |
| `--measure-reading-wide` | 720px | Blog text |
| `--measure-narrow` | 760px | News and blog rows, news article |
| `--measure-list` | 800px | Ranked lists, resources, About |
| `--measure-list-wide` | 1100px | Wikipedia ranked list |

### §2.4 Text rules

| Element | Rule |
|---|---|
| Long-form text (essays, blog, evidence) | `--leading-long` (1.7) |
| Links | Colour `--link`, weight 500, underline on hover (colour `--link-hover`) |
| Verse reference (`.verse-ref`) | Monospace, weight 600, small caps |

### §2.5 Admin typography

The admin root keeps the browser default, so `1rem` is 16px at default settings. `.admin-app body` sets the 14px text size, and no rule sets a font size on the root.

| Element | Rule |
|---|---|
| Headings | `system-ui` stack as body, never serif. Weight 600. `h1` 1.5rem, `h2` 1.25rem, `h3` 1.1rem, `h4` 1rem |
| Body | 14px, line height 1.5 |
| `--admin-text-body` | 14px |
| `--admin-text-caption` | 13px |
| `--admin-text-small` | 12px |
| `--admin-text-xs` | 11px |
| `--admin-text-2xs` | 9px |
| `--admin-text-label` to `--admin-text-heading` | rem: 0.8125, 0.875, 0.9375, 1, 1.125, 1.25 |
| Sidebar section labels | 11px, weight 600, uppercase, `letter-spacing: 0.05em` |

A token name that both `variables.css` files define must resolve to the same value (1rem = 16px). The `--admin-text-*` px rows match the admin token file. The guide test is `api/tests/guide-style-foundations.test.js` (§2.5). It also checks that no admin rule sets a font size on the root. Admin CSS font sizes use tokens. A size that no token holds is a known gap, listed per file in `SIZE_BASELINE` in that test. Every page that loads `admin.css` has `class="admin-app"` on `<html>`. Base element rules start with `:where(.admin-app)`, so a component class outranks them. The test checks both.

### §2.6 Weight, leading, tracking

| Token | Value | Use |
|---|---|---|
| `--font-weight-medium` | 500 | Small labels |
| `--font-weight-semibold` | 600 | Counts, lane headings |
| `--font-weight-bold` | 700 | Era headings |
| `--leading-heading` | 1.3 | Headings drawn at a fixed size |
| `--tracking-caps` | 0.08em | Uppercase headings |

Weights use these tokens, never a literal weight (`bold` or 100-900), in `font-weight` or the `font` shorthand. Admin CSS uses `--admin-font-weight-medium`, `--admin-font-weight-semibold` and `--admin-font-weight-bold`. The guide test is `api/tests/guide-style-foundations.test.js` (§2.6).

---

## §3 Layout & Spacing

### §3.1 Container and grid

| Element | Rule |
|---|---|
| `.container` | Max-width `--container-max` (`1280px`), centered. Side padding `--page-gutter-mobile` (`1.125rem`) below `768px`, `1.5rem` from `768px`, `2rem` from `1280px` |
| `.grid` | 12 columns, gutter `--grid-gutter` (`1.5rem`). Columns span 12 below `768px` |
| `.card-grid` | 1 column, 2 from `768px`, 3 from `1024px`. Gap `--card-gap` (`1.5rem`) |

### §3.2 Spacing scale

| Token | Value |
|---|---|
| `--space-xs` | 0.25rem |
| `--space-sm` | 0.5rem |
| `--space-md` | 1rem |
| `--space-lg` | 1.5rem |
| `--space-xl` | 2rem |
| `--space-2xl` | 3rem |
| `--space-3xl` | 4rem |
| `--paragraph-gap` | 0.75rem (between body paragraphs) |
| `--page-gutter-mobile` | 1.125rem (page-level side padding below `768px`, screen only) |

### §3.3 Radii

| Token | Value |
|---|---|
| `--radius-sm` | 4px |
| `--radius-md` | 8px |
| `--radius-lg` | 16px |
| `--radius-round` | 50% |

### §3.4 Focus ring and opacity

| Token | Value | Use |
|---|---|---|
| `--focus-ring-width` | 2px | Outline width on a focused control |
| `--focus-ring-offset` | 2px | Outline gap |
| `--focus-ring-offset-dot` | 3px | Outline gap on a timeline dot |
| `--opacity-faint` | 0.15 | A dimmed timeline item |
| `--opacity-muted` | 0.6 | Era marker lines |

---

## §4 Responsive Breakpoints

Mobile-first: base styles target the smallest screen. Each `@media` rule adds layout upward.

### §4.1 Breakpoints

| Name | Min width | Token | Role |
|---|---|---|---|
| xs | 360px | none | Guideline only. No media query uses it. |
| sm | 480px | `--bp-sm` | Large and landscape phones |
| md | 768px | `--bp-md` | Tablets portrait. The sidebar opens by default from here. |
| lg | 1024px | `--bp-lg` | Multi-column layouts. Side-floated figures start here. |
| xl | 1280px | `--bp-xl` | Desktop. Container side padding becomes `2rem`. |
| 2xl | 1536px | `--bp-2xl` | Wide monitors |

- Max-width tokens: `--bp-sm-max` (480px), `--bp-md-max` (767px), `--bp-admin-sm` (600px), `--bp-lg-max` (1023px).
- Every `@media` width is one of `min-width` 480, 768, 1024, 1280, 1536 or `max-width` 480, 600, 767, 1023. `api/tests/guide-style-foundations.test.js` checks this.
- CSS cannot use custom properties inside `@media`. Each `@media` rule writes the literal number from `variables.css` (D-005).

### §4.2 Key layout shifts

| Width | Layout |
|---|---|
| `< 768px` | Single column. The sidebar is closed on load. When open, it stacks above the page content in normal flow (no overlay, no backdrop). Timeline and Arbor show the same draggable diagram as a desktop, with zoom controls. The Arbor box is `70svh` (`--diagram-viewport-height`). The Timeline box fills the screen above the footer, and a swipe up or down on it scrolls the page. |
| `≥ 768px` | The sidebar is open on load and pushes `main` and the footer right by `--sidebar-width` + `1.5rem`. |

### §4.3 Touch targets

| Control | Minimum height |
|---|---|
| Buttons and nav links | `44px` |
| `.btn--sm` and `.filter-chip` | `36px` |
| Small visual targets (timeline dots, map pins) | A transparent `44px` hit area |

---

## §5 Navigation

### §5.1 Sidebar

`.sidebar`:

| Property | Rule |
|---|---|
| Width | `--sidebar-width` (`260px`). Fixed to the left edge, `--bg-surface`, `1px solid var(--border)` right edge |
| Toggle button | `#sidebar-toggle`: fixed top-left (`--space-md` inset), `44px × 44px`, visible at every width. `Esc` closes the sidebar and returns focus to the button. Below `768px`, with the sidebar closed, `<main>` pads its top so the button covers no content |
| Default state | Open from `768px`, closed below. This holds on every page, including the home page |
| Motion | Slides in over `--duration-base` / `--ease-in-out` |
| Hover | `--bg-surface-alt` background on the hovered item |
| Active | Current page or its parent path: `--accent` text, weight 500, `3px solid var(--accent)` left border, `--bg-surface-alt` background |
| Home link | On hover or focus it scales to `0.985` and shows a 1px `--accent-gold` underline |

Items, in order: The Jesus Website (`/`), Evidence, Search, Diagrams, Timeline, Maps, Context, Debate, Resources, Collections, News, About, then Admin. Admin is pinned to the bottom behind a top border.

### §5.2 Footer

`<footer>`, a direct child of `<body>`, on every page with a sidebar, the home page included. It names the publisher in `.sr-only` text, which no sighted reader sees. Its styles are in `layout/footer.css`. Guide test: `api/tests/guide-style-foundations.test.js`.

| Part | Content |
|---|---|
| Left | 20px favicon, "© year The Jesus Website.", link "CC BY-NC", then "except" and the link "ESV text" to the ESV notice on the About page |
| Centre | Arbor, map and timeline pages only: the zoom controls (`.footer__center`, `.diagram-controls`), in the true middle of the footer |
| Right | Print, Copy Contents and Copy URL icon buttons, each named by `aria-label` and a hover tooltip. Copy Contents and Copy URL show a toast |
| Buttons | Zoom and page actions share one borderless look: `--text-secondary`, a `--icon-md` icon, `--bg-surface-alt` on hover, at least `--touch-target` square |
| Text size | `--footer-text`: grows with the screen width, from `--text-xs` to `--text-body` |
| One row | From `1024px` the diagram footer is one row, with the controls in the true middle from `1280px`. Below `1024px` it is two rows: the copyright, then the controls and the actions |
| Sticky | A footer with a centre slot stays at the bottom of the screen (`--z-diagram-footer`). The timeline detail panel, toasts and the cookie banner cover it. Other footers end the page |
| Phone (`≤767px`) | Only Back to start shows of the zoom buttons (`[data-zoom-step]` buttons hide). A pinch zooms. On other pages the actions sit under the copyright |
| Print | The footer does not print (§12.1) |
| Date line | Essay, response, blog and About pages show an italic `--text-xs` `--text-muted` line directly above the footer: `Created: <date>[, Edited: <date>]`. "Edited" appears only when the update day is later than the creation day. Every created and edited dates line is italic, including the Evidence page's own line (§9.3). The record number line under it has the same italic style. Guide test: `api/tests/guide-style-foundations.test.js` |

### §5.3 Invisible header (SEO & accessibility)

Every page has a visually hidden `<header class="sr-only">`. No visible top header bar exists.

- It holds the page's only `h1` and the skip link. Visible headings start at `h2`.
- Skip link (`<a class="skip-link" href="#main-content">Skip to content</a>`): off-screen until keyboard focus. Then it shows top-left on `--accent` with white text. It slides in over `--duration-fast`.
- Both rules live in `base/invisible-header.css`.

---

## §7 Icon System

### §7.1 Library and delivery

Feather Icons (MIT, SVG-based, 24px artboard, 2px stroke).

All icons come from one SVG sprite at `frontend/assets/images/feather-sprite.svg`. Reference icons via `<use href="/assets/images/feather-sprite.svg#icon-name">`. No CDN, no font files, no runtime JS dependency — one HTTP request cached for the session (SR-2, SR-3).

### §7.2 Sizing

Tokens, with classes `.icon-sm` … `.icon-xl`.

| Token | Size | Use |
|---|---|---|
| `--icon-sm` | 16px | Inline with text, badges |
| `--icon-md` | 20px | Buttons, nav items (default) |
| `--icon-lg` | 24px | Standalone actions |
| `--icon-xl` | 32px | Feature icons |

### §7.3 Color

| Icon | Colour |
|---|---|
| Inside a button | Inherits the button text colour |
| Standalone | `--text-secondary` |
| Active or hover | `--accent` |
| Muted or disabled | `--text-muted` |

### §7.4 Usage rules

- Icon-only controls must have `aria-label` or `title`.
- Never scale icons with `font-size`; use `width` / `height` on the SVG.
- When no Feather icon fits, use a bespoke inline-SVG line-art glyph with the same stroke weight, sizing tokens and colour rules.
