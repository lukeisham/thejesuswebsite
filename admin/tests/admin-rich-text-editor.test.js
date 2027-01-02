// AdminRichTextEditor tests — node:test + node:assert.
// Mapping round-trips run against the real vendored schema (loaded from
// admin/assets/vendor/prosemirror/prosemirror.js, as an editor page loads
// it) without a browser. Real typing, selection, undo and node-view
// behaviour in the view need a real browser; a fake DOM cannot prove them.

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

require("../assets/vendor/prosemirror/prosemirror.js");
require("../assets/js/admin-rich-text-table.js");
require("../assets/js/admin-rich-text-paste.js");
const Editor = require("../assets/js/admin-rich-text-editor.js");
const vendor = globalThis.ProseMirrorVendor;

test("AI marks and block uses survive a round trip and toggle on a selection", () => {
  const stored = {
    version: 1,
    blocks: [
      { type: "paragraph", content: [{ type: "text", text: "made", marks: [{ type: "ai", uses: ["generation"] }] }] },
      { type: "video", videoId: "abcdefghijk", title: null, aiUses: ["analysis"] },
      { type: "table", rows: [{ cells: [{ header: false, align: null, colspan: 1, rowspan: 1, colwidth: null, content: [{ type: "paragraph", content: [] }] }] }], aiUses: ["search"] },
    ],
  };
  const schema = Editor.createSchemaWithTables(vendor);
  const doc = schema.nodeFromJSON(Editor.documentToPmJson(stored));
  assert.deepEqual(Editor.pmJsonToDocument(doc.toJSON()), stored);

  const selection = vendor.TextSelection.create(doc, 1, 5);
  const state = vendor.EditorState.create({ doc, selection });
  const added = Editor.aiTransaction(state, "search").doc.toJSON();
  assert.deepEqual(Editor.pmJsonToDocument(added).blocks[0].content[0].marks, [{ type: "ai", uses: ["generation", "search"] }]);
  const cleared = Editor.aiTransaction(state, null).doc.toJSON();
  assert.equal(Editor.pmJsonToDocument(cleared).blocks[0].content[0].marks, undefined);
});

test("a cursor in marked text shows its use and removes the whole stretch", () => {
  const schema = Editor.createSchema(vendor);
  const ai = schema.marks.ai.create({ uses: ["search"] });
  const doc = schema.node("doc", null, [schema.node("paragraph", null, [
    schema.text("ab", [ai]), schema.text("cd", [schema.marks.bold.create(), ai]), schema.text("ef"),
  ])]);
  const at = (pos) => vendor.EditorState.create({ doc, selection: vendor.TextSelection.create(doc, pos) });
  assert.deepEqual(Editor.aiUsesAt(at(2)), ["search"]);
  assert.equal(Editor.aiTransaction(at(2), "search").doc.rangeHasMark(1, 7, schema.marks.ai), false);
  assert.deepEqual(Editor.aiUsesAt(at(6)), []);
  assert.equal(Editor.aiTransaction(at(6), "search"), null);
});

test("a part with two AI uses gets one colour band for each", () => {
  const mark = Editor.createSchema(vendor).marks.ai.create({ uses: ["search", "analysis"] });
  const attrs = mark.type.spec.toDOM(mark)[1];
  assert.equal(attrs.style, "--ai-bands: linear-gradient(to bottom, var(--ai-analysis) 0% 50%, var(--ai-search) 50% 100%)");
});

const FIXTURE = {
  version: 1,
  blocks: [
    { type: "heading", level: 1, content: [{ type: "text", text: "Title" }] },
    { type: "heading", level: 2, content: [{ type: "text", text: "Section" }] },
    {
      type: "paragraph",
      content: [
        { type: "text", text: "Bold ", marks: [{ type: "bold" }] },
        {
          type: "text", text: "italic highlight link",
          marks: [
            { type: "italic" }, { type: "highlight" },
            { type: "link", href: "https://example.org/x" },
          ],
        },
        { type: "mla", sourceId: 42 },
        { type: "footnote", text: "A note." },
        { type: "identifier", identifierId: 7 },
        { type: "hardBreak" },
        { type: "text", text: "after break" },
      ],
    },
    { type: "bulletList", items: [[{ type: "text", text: "one" }], [{ type: "text", text: "two" }]] },
    { type: "orderedList", start: 3, items: [[{ type: "text", text: "three" }]] },
    { type: "blockquote", content: [{ type: "paragraph", content: [{ type: "text", text: "quoted" }] }] },
    {
      type: "table",
      rows: [
        {
          cells: [
            { header: true, align: "left", colspan: 2, rowspan: 1, colwidth: [120, 80], content: [{ type: "paragraph", content: [{ type: "text", text: "Wide header" }] }] },
            { header: true, align: "right", colspan: 1, rowspan: 2, colwidth: [60], content: [{ type: "paragraph", content: [{ type: "text", text: "Tall" }] }] },
          ],
        },
        {
          cells: [
            { header: false, align: "center", colspan: 1, rowspan: 1, colwidth: [120], content: [{ type: "paragraph", content: [{ type: "text", text: "a" }] }] },
            { header: false, align: null, colspan: 1, rowspan: 1, colwidth: [80], content: [{ type: "paragraph", content: [{ type: "text", text: "b" }] }] },
          ],
        },
      ],
    },
    { type: "figure", pictureId: 9, src: "/uploads/x.jpg", caption: "Cap", alt: "Alt", credit: "Cr", align: "left", size: "800x600" },
    { type: "pullQuote", content: [{ type: "text", text: "Pull this." }] },
    { type: "video", videoId: "abc123", title: "Talk" },
  ],
};

const text = (value) => ({ type: "text", text: value });
const para = (...content) => ({ type: "paragraph", content });
const BREAK = { type: "hardBreak" };

function formatted(blocks, format, select) {
  const schema = Editor.createSchemaWithTables(vendor);
  const doc = schema.nodeFromJSON(Editor.documentToPmJson({ version: 1, blocks }));
  let state = vendor.EditorState.create({ doc, selection: select && select(doc) });
  if (!select) vendor.baseKeymap["Mod-a"](state, (all) => { state = state.apply(all); });
  const tr = Editor.formatTransaction(vendor, state, format);
  tr.doc.check();
  return Editor.pmJsonToDocument(tr.doc.toJSON()).blocks;
}

const atEnd = (doc) => vendor.TextSelection.create(doc, doc.content.size - 1);

test("a block format on one line leaves the lines above it alone", () => {
  const blocks = [para(text("above"), BREAK, BREAK, text("below"))];
  assert.deepEqual(formatted(blocks, { type: "bulletList" }, atEnd), [
    para(text("above")), para(), { type: "bulletList", items: [[text("below")]] },
  ]);
  assert.deepEqual(formatted([para(text("above"), BREAK, text("below"))], { type: "heading", level: 1 }, atEnd), [
    para(text("above")), { type: "heading", level: 1, content: [text("below")] },
  ]);
});

test("a block format on a selection of everything reaches every line", () => {
  const blocks = [
    para(text("one"), BREAK, BREAK, text("two")),
    { type: "bulletList", items: [[text("three")]] },
    { type: "heading", level: 2, content: [text("four")] },
  ];
  assert.deepEqual(formatted(blocks, { type: "orderedList" }), [
    { type: "orderedList", items: [[text("one")]] },
    para(),
    { type: "orderedList", items: [[text("two")], [text("three")], [text("four")]] },
  ]);
});

test("a format that every selected line has comes off", () => {
  const list = [{ type: "bulletList", items: [[text("one")], [text("two")]] }];
  assert.deepEqual(formatted(list, { type: "bulletList" }), [para(text("one")), para(text("two"))]);
  const headings = [
    { type: "heading", level: 1, content: [text("one")] },
    { type: "heading", level: 1, content: [text("two")] },
  ];
  assert.deepEqual(formatted(headings, { type: "heading", level: 1 }), [para(text("one")), para(text("two"))]);
  const quote = [{ type: "blockquote", content: [para(text("one"))] }];
  assert.deepEqual(formatted(quote, { type: "blockquote" }), [para(text("one"))]);
});

test("vendored bundle version matches the wrapper's recorded version", () => {
  assert.equal(vendor.version, Editor.VENDOR_VERSION);
});

test("every basic-set element round-trips byte-identically over 3 cycles", () => {
  const schema = Editor.createSchemaWithTables(vendor);
  let current = FIXTURE;
  for (let cycle = 0; cycle < 3; cycle++) {
    const node = schema.nodeFromJSON(Editor.documentToPmJson(current));
    node.check();
    current = Editor.pmJsonToDocument(node.toJSON());
    assert.deepEqual(current, FIXTURE, `cycle ${cycle + 1} diverged`);
  }
});

test("empty values are one empty paragraph", () => {
  for (const value of [null, undefined, "", { version: 1, blocks: [] }]) {
    assert.deepEqual(Editor.normaliseDocument(value), {
      version: 1, blocks: [{ type: "paragraph", content: [] }],
    });
  }
  assert.deepEqual(
    Editor.pmJsonToDocument({ type: "doc", content: [{ type: "paragraph" }] }),
    { version: 1, blocks: [{ type: "paragraph", content: [] }] });
});

test("a JSON string value is accepted, other strings are refused", () => {
  assert.deepEqual(Editor.normaliseDocument(JSON.stringify(FIXTURE)), FIXTURE);
  assert.throws(() => Editor.normaliseDocument("**markdown**"), /not a document/);
  assert.throws(() => Editor.normaliseDocument({ version: 2, blocks: [] }), /unsupported version/);
});

test("unknown blocks, inline nodes and marks are refused by name", () => {
  assert.match(
    Editor.validateDocument({ version: 1, blocks: [{ type: "codeBlock", content: [] }] })[0],
    /unknown block type codeBlock/);
  assert.match(
    Editor.validateDocument({
      version: 1,
      blocks: [{ type: "paragraph", content: [{ type: "emoji", text: "x" }] }],
    })[0],
    /unknown inline type emoji/);
  assert.match(
    Editor.validateDocument({
      version: 1,
      blocks: [{
        type: "paragraph",
        content: [{ type: "text", text: "x", marks: [{ type: "underline" }] }],
      }],
    })[0],
    /unknown mark underline/);
  assert.throws(
    () => Editor.pmJsonToDocument({ type: "doc", content: [{ type: "horizontalRule" }] }),
    /unknown block type horizontalRule/);
});

test("heading levels, link addresses and figure sources are checked", () => {
  assert.match(
    Editor.validateDocument({
      version: 1, blocks: [{ type: "heading", level: 3, content: [] }],
    })[0], /heading level must be 1 or 2/);
  assert.match(
    Editor.validateDocument({
      version: 1,
      blocks: [{
        type: "paragraph",
        content: [{ type: "text", text: "x", marks: [{ type: "link", href: "javascript:alert(1)" }] }],
      }],
    })[0], /unsafe link address/);
  assert.match(
    Editor.validateDocument({
      version: 1,
      blocks: [{ type: "figure", pictureId: null, src: "https://example.org/x.jpg", caption: null, alt: null, credit: null, align: null, size: null }],
    })[0], /never a URL or SVG/);
  assert.match(
    Editor.validateDocument({
      version: 1,
      blocks: [{ type: "figure", pictureId: null, src: "/uploads/x.svg", caption: null, alt: null, credit: null, align: null, size: null }],
    })[0], /never a URL or SVG/);
});

test("link rule accepts relative and http/https, refuses the rest", () => {
  assert.equal(Editor.isSafeHref("https://example.org/a"), true);
  assert.equal(Editor.isSafeHref("http://example.org"), true);
  assert.equal(Editor.isSafeHref("/contextual-essays/a-b"), true);
  assert.equal(Editor.isSafeHref("javascript:alert(1)"), false);
  assert.equal(Editor.isSafeHref("data:text/html,x"), false);
  assert.equal(Editor.isSafeHref("example.com/x"), false);
  assert.equal(Editor.isSafeHref(""), false);
});

test("schema holds only the basic set", () => {
  const schema = Editor.createSchemaWithTables(vendor);
  const nodes = Object.keys(schema.nodes).sort();
  assert.deepEqual(nodes, [
    "blockquote", "bulletList", "doc", "figure", "footnote", "hardBreak",
    "heading", "identifier", "listItem", "mla", "orderedList", "paragraph",
    "pullQuote", "table", "table_cell", "table_header", "table_row",
    "text", "video",
  ]);
  assert.deepEqual(Object.keys(schema.marks).sort(),
    ["ai", "bold", "highlight", "italic", "link"]);
});

test("toolbar is the approved set, and Highlight is off unless a caller asks", () => {
  assert.equal(Editor.normaliseFeatures().highlight, false);
  assert.equal(Editor.normaliseFeatures({ cite: false }).highlight, false);
  assert.equal(Editor.normaliseFeatures({ highlight: true }).highlight, true);
  assert.deepEqual(Editor.TOOLBAR.map((item) => item.label), [
    "Bold", "Italic", "Highlight", "Heading", "Subheading", "• List", "1. List", "Quote",
    "Link", "Table", "Picture", "Pull quote", "Cite", "Footnote", "Undo", "Redo",
  ]);
});

test("features normalise from object and list forms", () => {
  const all = Editor.normaliseFeatures();
  assert.equal(all.table, true);
  assert.equal(Editor.normaliseFeatures({ table: false, cite: false }).table, false);
  assert.equal(Editor.normaliseFeatures({ table: false }).cite, true);
  const listed = Editor.normaliseFeatures(["bold", "italic"]);
  assert.equal(listed.bold, true);
  assert.equal(listed.table, false);
});

test("figureFromUpload follows the picture contract", () => {
  assert.deepEqual(
    Editor.figureFromUpload({
      id: 9, image_path: "/uploads/x.jpg", width: 800, height: 600,
      alt: "Registry alt", caption: "Registry caption", credit: null,
    }),
    {
      type: "figure", pictureId: 9, src: "/uploads/x.jpg",
      caption: "Registry caption", alt: "Registry alt", credit: null,
      align: null, size: "800x600",
    });
  // A per-use empty string is explicitly blank and wins over the registry.
  assert.equal(
    Editor.figureFromUpload(
      { id: 9, image_path: "/uploads/x.jpg", alt: "Registry alt" }, { alt: "" }).alt,
    "");
  // The older upload response behind the same shape: no registry id yet.
  assert.deepEqual(
    Editor.figureFromUpload({ image_path: "/uploads/y.png", width: 10, height: 5 }),
    {
      type: "figure", pictureId: null, src: "/uploads/y.png", caption: null,
      alt: null, credit: null, align: null, size: "10x5",
    });
});

// ── Mount failures are visible ──────────────────────────────────────────────

function fakeContainer() {
  return {
    children: [],
    appendChild(child) { this.children.push(child); return child; },
  };
}

function withFakeDocument(fn) {
  const saved = global.document;
  global.document = {
    createElement(tag) {
      return {
        tag, children: [], className: "", textContent: "", attrs: {},
        setAttribute(name, value) { this.attrs[name] = value; },
        appendChild(child) { this.children.push(child); return child; },
      };
    },
  };
  try { return fn(); } finally { global.document = saved; }
}

test("mount with no vendored library shows a visible error", () => {
  withFakeDocument(() => {
    const saved = globalThis.ProseMirrorVendor;
    delete globalThis.ProseMirrorVendor;
    try {
      const container = fakeContainer();
      const handle = Editor.mount(container, { value: FIXTURE });
      assert.match(handle.error, /could not load/);
      assert.equal(container.children.length, 1);
      assert.match(container.children[0].textContent, /could not load/);
      assert.equal(container.children[0].attrs.role, "alert");
      assert.throws(() => handle.getValue(), /could not load/);
    } finally {
      globalThis.ProseMirrorVendor = saved;
    }
  });
});

test("mount with a version-mismatched library shows a visible error", () => {
  withFakeDocument(() => {
    const saved = globalThis.ProseMirrorVendor;
    globalThis.ProseMirrorVendor = { version: "prosemirror-model@0.0.0" };
    try {
      const container = fakeContainer();
      const handle = Editor.mount(container, { value: FIXTURE });
      assert.match(handle.error, /does not match/);
      assert.match(container.children[0].textContent, /does not match/);
    } finally {
      globalThis.ProseMirrorVendor = saved;
    }
  });
});

test("mount with a value that does not map shows a visible error", () => {
  withFakeDocument(() => {
    const container = fakeContainer();
    const handle = Editor.mount(container, {
      value: { version: 1, blocks: [{ type: "codeBlock", content: [] }] },
    });
    assert.match(handle.error, /could not be opened/);
    assert.match(container.children[0].textContent, /unknown block type codeBlock/);
  });
});

test("the editable surface carries spellcheck and lang en-AU", () => {
  const source = fs.readFileSync(
    path.join(__dirname, "..", "assets", "js", "admin-rich-text-editor.js"), "utf8");
  assert.match(source, /spellcheck: "true"/);
  assert.match(source, /lang: "en-AU"/);
  // No column-resizing, merge or split command is reachable from the wrapper.
  assert.doesNotMatch(source, /columnResizing|mergeCells|splitCell/);
  // The wrapper is the only house file naming the vendored global.
  const jsDir = path.join(__dirname, "..", "assets", "js");
  const naming = fs.readdirSync(jsDir)
    .filter((name) => name.endsWith(".js"))
    .filter((name) => fs.readFileSync(path.join(jsDir, name), "utf8")
      .includes("ProseMirrorVendor"));
  assert.deepEqual(naming, ["admin-rich-text-editor.js"]);
});

// The modifier key name is read from navigator at call time. Each test
// swaps navigator for a stub and restores the node one afterwards.
function withNavigator(stub, run) {
  const had = Object.getOwnPropertyDescriptor(globalThis, "navigator");
  Object.defineProperty(globalThis, "navigator", { value: stub, configurable: true, writable: true });
  try {
    return run();
  } finally {
    if (had) Object.defineProperty(globalThis, "navigator", had);
    else delete globalThis.navigator;
  }
}

test("the modifier key is Cmd on Mac and iPad, Ctrl elsewhere", () => {
  const mac = { platform: "MacIntel", userAgent: "Mozilla/5.0 (Macintosh)" };
  const ipad = { platform: "MacIntel", userAgent: "Mozilla/5.0 (Macintosh; iPad)" };
  const windows = { platform: "Win32", userAgent: "Mozilla/5.0 (Windows NT 10.0)" };
  assert.equal(withNavigator(mac, () => Editor.modifierKeyName()), "Cmd");
  assert.equal(withNavigator(ipad, () => Editor.modifierKeyName()), "Cmd");
  assert.equal(withNavigator(windows, () => Editor.modifierKeyName()), "Ctrl");
});

test("the modifier key falls back to Ctrl when navigator is missing or empty", () => {
  assert.equal(withNavigator(undefined, () => Editor.modifierKeyName()), "Ctrl");
  assert.equal(withNavigator({}, () => Editor.modifierKeyName()), "Ctrl");
});

test("shortcutText fills every {mod} with the platform key name", () => {
  const mac = { platform: "MacIntel", userAgent: "Macintosh" };
  assert.equal(
    withNavigator(mac, () => Editor.shortcutText("Undo ({mod}+Z) and {mod}+Shift+Z")),
    "Undo (Cmd+Z) and Cmd+Shift+Z");
  assert.equal(
    withNavigator({ platform: "Linux x86_64" }, () => Editor.shortcutText("Link ({mod}+K)")),
    "Link (Ctrl+K)");
});

test("every toolbar title that names a shortcut uses the {mod} placeholder", () => {
  const withKeys = Editor.TOOLBAR.filter((item) => /\+/.test(item.title));
  assert.equal(withKeys.length, 5);
  withKeys.forEach((item) => assert.match(item.title, /^[^+]*\(\{mod\}\+/, item.id));
});

test("applyShortcutText rewrites marked hint elements under a root", () => {
  const hints = [{ textContent: "{mod}+Enter saves." }, { textContent: "{mod}+Shift+Enter publishes." }];
  const root = { querySelectorAll: (selector) => (selector === "[data-shortcut-text]" ? hints : []) };
  withNavigator({ platform: "MacIntel", userAgent: "Macintosh" }, () => Editor.applyShortcutText(root));
  assert.deepEqual(hints.map((hint) => hint.textContent),
    ["Cmd+Enter saves.", "Cmd+Shift+Enter publishes."]);
});

test("Enter beside a line break makes one paragraph break, with no blank line", () => {
  const text = (value) => ({ type: "text", text: value });
  const br = { type: "hardBreak" };
  const schema = Editor.createSchemaWithTables(vendor);
  const doc = schema.nodeFromJSON(Editor.documentToPmJson({
    version: 1,
    blocks: [{ type: "paragraph", content: [text("one"), br, br, text("two")] }],
  }));
  const at = (position) => vendor.EditorState.create({ doc, selection: vendor.TextSelection.create(doc, position) });
  for (const position of [4, 5, 6]) {
    const tr = Editor.breakToParagraphTransaction(at(position));
    assert.deepEqual(Editor.pmJsonToDocument(tr.doc.toJSON()).blocks, [
      { type: "paragraph", content: [text("one")] },
      { type: "paragraph", content: [text("two")] },
    ]);
  }
  assert.equal(Editor.breakToParagraphTransaction(at(2)), null);
});

test("a footnote with a noteId round-trips unchanged, beside a plain footnote", () => {
  const stored = {
    version: 1,
    blocks: [{
      type: "paragraph",
      content: [
        { type: "footnote", text: "Shared note.", noteId: 5 },
        { type: "footnote", text: "Plain note." },
      ],
    }],
  };
  const schema = Editor.createSchemaWithTables(vendor);
  const doc = schema.nodeFromJSON(Editor.documentToPmJson(stored));
  assert.deepEqual(Editor.pmJsonToDocument(doc.toJSON()), stored);
});

test("a footnote noteId survives copy and paste through its DOM form", () => {
  const schema = Editor.createSchemaWithTables(vendor);
  const node = schema.nodes.footnote.create({ text: "Shared note.", noteId: 5 });
  const [tag, attrs] = schema.nodes.footnote.spec.toDOM(node);
  assert.equal(tag, "span");
  assert.equal(attrs["data-rich-footnote-note-id"], "5");
  assert.equal(attrs["data-rich-footnote"], "Shared note.");

  const plain = schema.nodes.footnote.spec.toDOM(schema.nodes.footnote.create({ text: "Plain." }));
  assert.equal("data-rich-footnote-note-id" in plain[1], false);
});

test("a footnote noteId that is not a positive integer is refused", () => {
  for (const noteId of [0, -1, 1.5, "5"]) {
    assert.throws(() => Editor.documentToPmJson({
      version: 1,
      blocks: [{ type: "paragraph", content: [{ type: "footnote", text: "x", noteId }] }],
    }), /noteId must be a positive integer/);
  }
});

test("editing a linked footnote's text drops its noteId; an unchanged text keeps it", () => {
  const linked = { text: "Shared note.", noteId: 5 };
  assert.deepEqual(Editor.footnoteAttrsAfterEdit(linked, "Shared note."), { text: "Shared note.", noteId: 5 });
  assert.deepEqual(Editor.footnoteAttrsAfterEdit(linked, "Its own text."), { text: "Its own text.", noteId: null });
  assert.deepEqual(Editor.footnoteAttrsAfterEdit({ text: "Plain.", noteId: null }, "Plain."), { text: "Plain.", noteId: null });
});
