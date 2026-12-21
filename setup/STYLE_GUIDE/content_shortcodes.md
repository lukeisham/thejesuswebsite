_Part of the [Style Guide](INDEX.md) — §14: document nodes & inline markers._

---

## §14 Document Nodes & Inline Markers

Evidence descriptions, contextual essays, responses, historiography articles, blog posts, challenge bodies and challenge summaries are stored as a version 1 JSON document, `{"version": 1, "blocks": [...]}`, written in the rich-text editor. The public renderer is `frontend/assets/js/utils/rich-text.js`; the API validator is `api/lib/rich-text-document.js`; the editor wrapper is `admin/assets/js/admin-rich-text-editor.js`. The three hold the same block, inline and mark lists. An unconverted record still holds markdown with the legacy markers named below, read by `frontend/assets/js/utils/content-markers.js` during transition only; the format comes from the record's format marker, never guessed from content.

Blocks are `paragraph`, `heading` (level 1 or 2), `pullQuote`, `blockquote`, `bulletList`, `orderedList`, `figure`, `video` and `table`. Inline nodes are `text` (with `bold`, `italic`, `highlight` and `link` marks), `mla`, `footnote`, `identifier` and `hardBreak`. Table cells carry `header`, `align`, `colspan`, `rowspan`, `colwidth` and `content`. Nothing outside these lists is stored: an unknown block, mark or attribute is refused on save naming the field and path, and renders nothing in public.

| Node | Kind | Content types | Rendered as | § |
|---|---|---|---|---|
| `figure` | Block | All | A numbered figure | 14.1.1 |
| `pullQuote` | Block | All converted types | A pull quote | 14.1.2 |
| `video` | Block | Blog and collections | A click-to-play YouTube video | 14.1.3 |
| `mla` | Inline | All | Superscript link (blog: `(Author)`) | 14.2.1 |
| `footnote` | Inline | Essay, response, historiography | Superscript link to a footnote | 14.2.2 |
| `identifier` | Inline | All | Identifier badge | 14.2.3 |

### §14.1 Block-level nodes

A block-level node sits in the block list and renders as a block at that point in the body. Atomic nodes resolve in every block kind, including headings, lists, tables and block quotes; the legacy markers staying literal there is a markdown-only limitation.

#### §14.1.1 Figure — `figure` node

Inserted with the Picture button or Insert Image, never typed. The node carries exactly the shared picture contract fields:

| Field | Rule |
|---|---|
| `pictureId` | Registry id, or null only before registration or for an unregistered picture |
| `src` | Stored raster path, never a URL and never an SVG |
| `caption` | Visible caption, edited in the Images panel. Copied from the library at insert. Absent or empty shows no caption |
| `alt` | Alt text for readers who cannot see the picture, copied from the library at insert. An empty string is explicitly blank. An absent `alt` in a shortcode uses the caption; a document figure never does. Required unless the registry row is decorative; publishing is never blocked for a missing one |
| `credit` | Credit line shown after the caption, copied from the library at insert. Absent or empty shows no credit |
| `align` | Null in flow, or `left` / `right` floated on screens ≥1024px (§8.3). No centre or full-width form |
| `size` | Width-by-height pair set at insert from the picture's dimensions, so the page reserves the right box before it loads. Not user-edited |

Evidence descriptions: figure nodes move to the Pictures section above the description, in the standard figure box (§9.3). Aligned figures keep their float. The legacy form is the `[figure src="…" caption="…" alt="…" credit="…" align="…" size="…"]` shortcode in an unconverted body, attributes in that fixed order, every attribute after `src` optional; an old shortcode without `alt` or `credit` still parses, with the caption as the alt fallback for that figure only, and conversion stamps alt explicitly. `api/tests/guide-style-content_shortcodes.test.js` checks this field contract against the editor schema, the public renderer and both shortcode parsers.

#### §14.1.2 Pull quote — `pullQuote` block

The Pull quote toolbar button turns a paragraph into a pull quote, and choosing it again returns it to a paragraph. Available in every converted body type and styled per type (§9.10 for blog). Breakout child rows are unchanged and are not pull quotes. The legacy form is `[pullquote]…[/pullquote]` in an unconverted blog post.

#### §14.1.3 Video — `video` block

| Field | Rule |
|---|---|
| `videoId` | The 11 characters after `v=` in the YouTube address |
| `title` | Shown on the play button and read by screen readers |

Blog posts and collections. Nothing is requested from YouTube until the visitor presses play. The legacy form is `[video id="…" title="…"]` in an unconverted body.

### §14.2 Inline nodes

An inline node can sit anywhere inside a paragraph, heading, list item, table cell or block quote.

#### §14.2.1 MLA citation — `mla` node

- Inserted at the cursor from the Bibliography panel; `sourceId` is the `id` of an MLA source attached to the item (§14.3). Never hand-typed.
- Essays, responses, historiography, challenges and evidence: a superscript link to that entry in the bibliography (`#mla-N`). The link text is the source's author, or `N` when the source has no author.
- Blog posts: an inline `(Author)`, or `(Source N)` when the source has no author. Blogs have no footnotes.
- The bibliography is the attached sources, not only the cited ones. Detaching a cited source warns first; a node whose source is detached or deleted shows a broken-citation state in admin and renders nothing publicly.
- The legacy form is `[mla:N]` in an unconverted body, resolving the same way.

#### §14.2.2 Footnote — `footnote` node

- Inserted at the cursor with the Footnote button or the Footnotes panel; the node holds its `text` in the document, so numbering follows node order and updates itself when notes move. At most 100 notes, each at most 1000 characters.
- Essays, responses and historiography only. A superscript link to the notes list (`#fn-N`); the marker carries `id="fnref-N"`, which the note's return arrow links to.
- The legacy form is `[fn:N]` in an unconverted body, where `N` is the footnote's position in its child-table list, never a row id.

#### §14.2.3 Identifier — `identifier` node

- Inserted from the identifiers panel; `identifierId` is the `id` of an identifier linked to the item.
- Renders as an inline badge. Label, first one that exists: `title`, manuscript number, IAA number, Pleiades name, source title, event name, individual, ISBN book title. With an `external_url`, the badge is a link with a small external-link icon.
- A manuscript identifier (manuscript number or manuscript title present) is the exception: its label is the common name (`manuscript_title`), else the technical name (`manuscript_number`) — the generic `title` never overrides it — and the badge links same-tab to its entry at `/resources/manuscripts.html#manuscript-<id>`, with no external-link icon. External webpages live on the entry, not on the badge. A draft manuscript renders its label unlinked, because it has no public entry yet. Renaming a manuscript in Admin Manuscripts corrects every badge. The identifiers panel on an evidence page follows the same rule.
- A node for an identifier that is not linked, or that has no label, renders nothing. The legacy form is `[id:N]` in an unconverted body.

### §14.3 Junction tables

A node resolves only against rows linked to the same item.

| Content type | MLA sources table | Identifiers table |
|---|---|---|
| Evidence | `evidence_mla_sources` | `evidence_identifiers` |
| Contextual essay | `context_essay_mla_sources` | `context_essay_identifiers` |
| Response | `response_mla_sources` | `response_identifiers` |
| Historiography | `historiography_mla_sources` | `historiography_identifiers` |
| Blog post | `blog_post_mla_sources` | `blog_post_identifiers` |
| Challenge | `challenge_mla_sources` | `challenge_identifiers` |

Footnote nodes hold their text in the document and need no junction. The footnote child tables (`essay_footnotes`, `response_footnotes`, `historiography_footnotes`) serve unconverted bodies only and retire with markdown.

### §14.4 Rules

1. **Nodes reference linked rows only.** An `mla` node's `sourceId` must match an `mla_sources.id` attached to the item. An `identifier` node's `identifierId` must match an `identifiers.id` linked to the item. Anything else renders nothing in public and shows as broken in admin.
2. **The document is the storage.** The database stores the JSON document, its format marker and its plain-text shadow. A node holds a row `id`, not a position, so reordering the bibliography does not change what a citation points to; footnote numbering derives from node order.
3. **Figure numbering** runs in the renderer. Every figure in the body counts in sequence, including floated figures (§8.3); evidence Pictures-section figures number with the primary picture.
4. **No raw HTML.** Stored text is never inserted as markup. Every text run, caption, alt text and attribute is escaped by the renderer, and pasted clipboard HTML is cleaned to the basic set before it enters a document.

### §14.5 Examples

#### §14.5.1 Essay body with all node types

```json
{"version": 1, "blocks": [
  {"type": "paragraph", "content": [{"type": "text", "text": "The archaeological evidence is limited but significant."}]},
  {"type": "figure", "pictureId": null, "src": "/assets/images/nazareth-farm.webp", "caption": "Remains of a first-century farmstead near Nazareth.", "alt": "Stone walls of a farmstead", "credit": null, "align": "right", "size": "1440x810"},
  {"type": "paragraph", "content": [
    {"type": "text", "text": "Recent excavations have uncovered several structures"},
    {"type": "identifier", "identifierId": 12},
    {"type": "text", "text": ". As Meyers notes"},
    {"type": "mla", "sourceId": 7},
    {"type": "text", "text": ", the agricultural nature of the settlement is well-attested"},
    {"type": "footnote", "text": "The dating follows the pottery sequence."},
    {"type": "text", "text": "."}
  ]}
]}
```

#### §14.5.2 Blog post with parenthetical citation

```json
{"version": 1, "blocks": [
  {"type": "paragraph", "content": [{"type": "text", "text": "The question of Jesus's literacy has generated substantial debate."}]},
  {"type": "pullQuote", "content": [{"type": "text", "text": "The evidence suggests Jesus could read Hebrew scripture but probably could not write at a professional scribal level."}]},
  {"type": "paragraph", "content": [
    {"type": "text", "text": "This position is supported by archaeological findings"},
    {"type": "mla", "sourceId": 3},
    {"type": "text", "text": "."}
  ]}
]}
```
