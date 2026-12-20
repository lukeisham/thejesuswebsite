// AdminRichTextPaste tests — node:test + node:assert.
// Word, Google Docs and web fixtures cleaned to the basic set, picture
// paste routed to upload with placeholder/rollback, plain-text paste and
// dropped-meaning reporting. The editor paste-hook integration itself is
// proved in Tier 3.

const test = require("node:test");
const assert = require("node:assert/strict");

const Paste = require("../assets/js/admin-rich-text-paste.js");

test("Word paste: styles and classes dropped, basic set kept", () => {
  const html =
    '<html xmlns:o="urn:schemas-microsoft-com:office:office"><head>' +
    '<meta name="Generator" content="Microsoft Word"><style>p.MsoNormal{font-size:11pt}</style></head>' +
    '<body><p class="MsoNormal"><b>Bold</b> and <i>italic</i> ' +
    '<span style="color:red">red</span> <u>underlined</u><o:p></o:p></p>' +
    '<p class="MsoNormal" style="text-align:center">Centred</p></body></html>';
  const cleaned = Paste.cleanHtml(html);
  assert.deepEqual(cleaned.blocks, [
    {
      type: "paragraph",
      content: [
        { type: "text", text: "Bold", marks: [{ type: "bold" }] },
        { type: "text", text: " and " },
        { type: "text", text: "italic", marks: [{ type: "italic" }] },
        { type: "text", text: " red underlined" },
      ],
    },
    { type: "paragraph", content: [{ type: "text", text: "Centred" }] },
  ]);
  assert.deepEqual(cleaned.dropped,
    ["text colour", "underline", "paragraph alignment"]);
});

test("Google Docs paste: wrapper and span styles cleaned", () => {
  const html =
    '<meta charset="utf-8"><b style="font-weight:normal" id="docs-internal-guid-x">' +
    '<p dir="ltr"><span style="font-size:11pt;font-family:Arial;font-weight:700">Heading-ish</span></p>' +
    '<ul><li dir="ltr"><span>one</span></li><li dir="ltr"><span>two</span></li></ul></b>';
  const cleaned = Paste.cleanHtml(html);
  assert.deepEqual(cleaned.blocks, [
    {
      type: "paragraph",
      content: [{ type: "text", text: "Heading-ish", marks: [{ type: "bold" }] }],
    },
    {
      type: "bulletList",
      items: [[{ type: "text", text: "one" }], [{ type: "text", text: "two" }]],
    },
  ]);
  assert.ok(cleaned.dropped.includes("font"));
  assert.ok(cleaned.dropped.includes("font size"));
});

test("web paste: headings, quote, links and highlight map to the basic set", () => {
  const html =
    "<h1>Big</h1><h3>Smaller</h3><h5>Deep</h5>" +
    "<blockquote><p>Quoted <mark>highlighted</mark></p></blockquote>" +
    '<p><a href="https://example.org/x">safe</a> ' +
    '<a href="javascript:alert(1)">unsafe</a> <a href="/local">local</a></p>';
  const cleaned = Paste.cleanHtml(html);
  assert.deepEqual(cleaned.blocks[0],
    { type: "heading", level: 1, content: [{ type: "text", text: "Big" }] });
  assert.deepEqual(cleaned.blocks[1],
    { type: "heading", level: 2, content: [{ type: "text", text: "Smaller" }] });
  assert.deepEqual(cleaned.blocks[2],
    { type: "heading", level: 2, content: [{ type: "text", text: "Deep" }] });
  assert.equal(cleaned.blocks[3].type, "blockquote");
  assert.deepEqual(cleaned.blocks[3].content[0].content[1],
    { type: "text", text: "highlighted", marks: [{ type: "highlight" }] });
  const links = cleaned.blocks[4].content.filter((item) => item.marks);
  assert.deepEqual(links.map((item) => item.marks[0].href),
    ["https://example.org/x", "/local"]);
  assert.ok(cleaned.dropped.includes("deeper heading levels (kept as Subheading)"));
  assert.ok(cleaned.dropped.includes("a link with an unsafe address"));
});

test("nested lists flatten with the loss named", () => {
  const cleaned = Paste.cleanHtml(
    "<ol start=\"3\"><li>three<ul><li>nested</li></ul></li><li>four</li></ol>");
  assert.deepEqual(cleaned.blocks, [{
    type: "orderedList", start: 3,
    items: [
      [{ type: "text", text: "three" }],
      [{ type: "text", text: "nested" }],
      [{ type: "text", text: "four" }],
    ],
  }]);
  assert.deepEqual(cleaned.dropped, ["nested list levels (items kept, flattened)"]);
});

test("table paste keeps header, alignment, spans and widths", () => {
  const html =
    "<table><thead><tr><th colspan=\"2\" style=\"text-align:left\" width=\"200\">Wide</th>" +
    "<th rowspan=\"2\">Tall</th></tr></thead>" +
    "<tbody><tr><td>a</td><td style=\"text-align:right\">b</td></tr></tbody></table>";
  const cleaned = Paste.cleanHtml(html);
  assert.equal(cleaned.blocks.length, 1);
  const table = cleaned.blocks[0];
  assert.equal(table.type, "table");
  assert.deepEqual(table.rows[0].cells[0], {
    header: true, align: "left", colspan: 2, rowspan: 1, colwidth: [100, 100],
    content: [{ type: "paragraph", content: [{ type: "text", text: "Wide" }] }],
  });
  assert.equal(table.rows[0].cells[1].rowspan, 2);
  assert.equal(table.rows[1].cells[1].align, "right");
});

test("pasted pictures and embeds are dropped and named, never hot-linked", () => {
  const cleaned = Paste.cleanHtml(
    '<p>Before</p><img src="https://example.org/x.jpg" alt="x">' +
    '<iframe src="https://video.example/embed/1"></iframe><p>After</p>');
  assert.deepEqual(cleaned.blocks.map((block) => block.type), ["paragraph", "paragraph"]);
  assert.deepEqual(cleaned.dropped,
    ["a picture that was not uploaded", "embedded media"]);
  assert.equal(JSON.stringify(cleaned.blocks).includes("example.org"), false);
});

test("the editor's own atomic chips paste back as nodes", () => {
  const html =
    '<p>Text <span data-rich-mla="42">Citation</span> ' +
    '<span data-rich-footnote="A note.">Footnote</span> ' +
    '<span data-rich-identifier="7">Identifier</span></p>' +
    '<aside data-rich-pull-quote="">Pull this.</aside>' +
    '<figure data-rich-figure="/uploads/x.jpg" data-rich-picture-id="9" ' +
    'data-rich-caption="Cap" data-rich-alt="Alt" data-rich-align="left" ' +
    'data-rich-size="800x600"><img src="/uploads/x.jpg" alt="Alt"></figure>' +
    '<div data-rich-video="abc123" data-rich-video-title="Talk">Video</div>';
  const cleaned = Paste.cleanHtml(html);
  assert.deepEqual(cleaned.blocks, [
    {
      type: "paragraph",
      content: [
        { type: "text", text: "Text " },
        { type: "mla", sourceId: 42 },
        { type: "text", text: " " },
        { type: "footnote", text: "A note." },
        { type: "text", text: " " },
        { type: "identifier", identifierId: 7 },
      ],
    },
    { type: "pullQuote", content: [{ type: "text", text: "Pull this." }] },
    {
      type: "figure", pictureId: 9, src: "/uploads/x.jpg", caption: "Cap",
      alt: "Alt", credit: null, align: "left", size: "800x600",
    },
    { type: "video", videoId: "abc123", title: "Talk" },
  ]);
  assert.deepEqual(cleaned.dropped, []);
});

test("script and style content never enters the document", () => {
  const cleaned = Paste.cleanHtml(
    "<p>Safe</p><script>alert(1)</script><style>p{color:red}</style>");
  assert.deepEqual(cleaned.blocks,
    [{ type: "paragraph", content: [{ type: "text", text: "Safe" }] }]);
});

test("plain text paste: blank lines are paragraphs, single breaks are forced", () => {
  assert.deepEqual(Paste.plainTextToBlocks("One\nstill one\n\nTwo"), [
    {
      type: "paragraph",
      content: [
        { type: "text", text: "One" }, { type: "hardBreak" },
        { type: "text", text: "still one" },
      ],
    },
    { type: "paragraph", content: [{ type: "text", text: "Two" }] },
  ]);
  assert.deepEqual(Paste.cleanPaste({ text: "Only text" }).source, "text");
  assert.deepEqual(Paste.cleanPaste({ html: "<p>Html</p>", text: "Text" }).source, "html");
});

test("droppedSummary names the loss for the toast", () => {
  assert.equal(Paste.droppedSummary([]), "");
  assert.equal(
    Paste.droppedSummary(["underline", "text colour"]),
    "Paste cleaned to the basic set. Dropped: underline, text colour.");
});

test("extractFiles takes image files from files or items", () => {
  const image = { type: "image/png", name: "x.png" };
  assert.deepEqual(Paste.extractFiles({ files: [image, { type: "text/plain" }] }), [image]);
  assert.deepEqual(
    Paste.extractFiles({
      files: [],
      items: [{ kind: "file", type: "image/jpeg", getAsFile: () => image }],
    }),
    [image]);
  assert.deepEqual(Paste.extractFiles(null), []);
});

test("pasted picture upload replaces its placeholder on success", async () => {
  const events = [];
  const result = await Paste.handlePastedFiles([{ name: "x.png" }], {
    upload: async () => ({ image_path: "/uploads/x.png", width: 10, height: 5 }),
    figureFromUpload: (reference) => ({ type: "figure", src: reference.image_path }),
    insertPlaceholder: (id) => events.push(["placeholder", id]),
    replacePlaceholder: (id, figure) => events.push(["replace", id, figure.src]),
    removePlaceholder: (id) => events.push(["remove", id]),
  });
  assert.deepEqual(result, { inserted: 1, failed: 0 });
  assert.equal(events[0][0], "placeholder");
  assert.deepEqual(events[1], ["replace", events[0][1], "/uploads/x.png"]);
});

test("pasted picture upload failure rolls the placeholder back", async () => {
  const events = [];
  const result = await Paste.handlePastedFiles([{ name: "x.png" }], {
    upload: async () => { throw new Error("too large"); },
    figureFromUpload: () => { throw new Error("must not be called"); },
    insertPlaceholder: (id) => events.push(["placeholder", id]),
    replacePlaceholder: () => events.push(["replace"]),
    removePlaceholder: (id) => events.push(["remove", id]),
    onError: (err) => events.push(["error", err.message]),
  });
  assert.deepEqual(result, { inserted: 0, failed: 1 });
  assert.deepEqual(events.map((event) => event[0]), ["placeholder", "remove", "error"]);
  assert.equal(events[1][1], events[0][1]);
});
