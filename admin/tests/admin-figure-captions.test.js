// AdminFigureCaptions unit tests
// Run with: node --test admin/tests/admin-figure-captions.test.js
// Covers buildRowViewModels (row->figure index mapping), createDebouncer, and
// the caption/alt/credit inputs that mount() builds, run against a small
// fake DOM. Stage B: only the field the author changed is written back, so
// an untouched null keeps inheriting the registry value and clearing a
// field is an explicit blank.

const test = require("node:test");
const assert = require("node:assert");

// admin-figure-captions.js expects AdminFigureShortcodes to already be a
// global (it's a classic script loaded after admin-figure-shortcodes.js in
// the browser) — replicate that load order here.
require("../assets/js/admin-figure-shortcodes.js");
const AdminFigureCaptions = require("../assets/js/admin-figure-captions.js");

const { buildRowViewModels, createDebouncer } = AdminFigureCaptions;

// ── buildRowViewModels ───────────────────────────────────────────────────────

test("buildRowViewModels: empty text yields no rows", function () {
  assert.deepStrictEqual(buildRowViewModels(""), []);
});

test("buildRowViewModels: row 2 maps to the second figure, not a stale offset", function () {
  const text =
    '[figure src="/a.webp" caption="First"]\n\n[figure src="/b.webp" caption="Second"]';
  const rows = buildRowViewModels(text);
  assert.strictEqual(rows.length, 2);
  assert.strictEqual(rows[1].index, 1);
  assert.strictEqual(rows[1].caption, "Second");
  assert.strictEqual(rows[1].src, "/b.webp");
});

test("buildRowViewModels: rebuild after an external textarea edit re-maps correctly", function () {
  const before = '[figure src="/a.webp" caption="Only"]';
  const rowsBefore = buildRowViewModels(before);
  assert.strictEqual(rowsBefore.length, 1);

  // Simulate an external edit (e.g. Insert Image) adding a figure ahead of
  // the tracked one — a stale index would now point at the wrong figure.
  const after =
    '[figure src="/new.webp" caption="Inserted"]\n\n' + before;
  const rowsAfter = buildRowViewModels(after);
  assert.strictEqual(rowsAfter.length, 2);
  assert.strictEqual(rowsAfter[0].caption, "Inserted");
  assert.strictEqual(rowsAfter[1].caption, "Only");
});

test("buildRowViewModels: ids are unique per row", function () {
  const text =
    '[figure src="/a.webp"]\n\n[figure src="/b.webp"]\n\n[figure src="/c.webp"]';
  const rows = buildRowViewModels(text);
  const captionIds = rows.map((r) => r.captionId);
  assert.strictEqual(new Set(captionIds).size, captionIds.length);
});

// ── createDebouncer ──────────────────────────────────────────────────────────

test("createDebouncer: only the last scheduled call fires", function (t) {
  t.mock.timers.enable({ apis: ["setTimeout"] });

  let calls = 0;
  const schedule = createDebouncer(() => calls++, 250);

  schedule();
  t.mock.timers.tick(100);
  schedule(); // reset the timer before it fires
  t.mock.timers.tick(100);
  assert.strictEqual(calls, 0, "should not have fired yet");

  t.mock.timers.tick(150);
  assert.strictEqual(calls, 1, "should fire exactly once after the debounce window");
});

test("createDebouncer: fires again on a subsequent schedule after settling", function (t) {
  t.mock.timers.enable({ apis: ["setTimeout"] });

  let calls = 0;
  const schedule = createDebouncer(() => calls++, 250);

  schedule();
  t.mock.timers.tick(250);
  assert.strictEqual(calls, 1);

  schedule();
  t.mock.timers.tick(250);
  assert.strictEqual(calls, 2);
});

// ── mount: spellcheck ────────────────────────────────────────────────────────

test("mount: the caption input has spellcheck on", function () {
  function FakeElement(tag) {
    this.tag = tag;
    this.children = [];
    this.value = "";
    this._listeners = {};
  }
  FakeElement.prototype.appendChild = function (c) {
    this.children.push(c);
    return c;
  };
  FakeElement.prototype.removeChild = function (c) {
    this.children.splice(this.children.indexOf(c), 1);
  };
  FakeElement.prototype.setAttribute = function () {};
  FakeElement.prototype.addEventListener = function () {};
  Object.defineProperty(FakeElement.prototype, "firstChild", {
    get: function () {
      return this.children[0] || null;
    },
  });

  var textarea = new FakeElement("textarea");
  textarea.value = '[figure src="/a.webp" caption="One"]';
  var savedElement = global.Element;
  var savedDocument = global.document;
  global.Element = FakeElement;
  global.document = {
    getElementById: function () {
      return textarea;
    },
    createElement: function (tag) {
      return new FakeElement(tag);
    },
  };

  try {
    var container = new FakeElement("div");
    AdminFigureCaptions.mount(container, { textareaId: "body" });

    var list = container.children[0];
    var fields = list.children[0].children[1];
    var inputs = [];
    (function collect(node) {
      if (node.tag === "input") inputs.push(node);
      node.children.forEach(collect);
    })(fields);
    assert.strictEqual(inputs.length, 3, "caption, alt and credit inputs");
    assert.strictEqual(inputs[0].spellcheck, true, "caption spellcheck on");
    assert.strictEqual(inputs[1].spellcheck, true, "alt spellcheck on");
    assert.strictEqual(inputs[2].spellcheck, false, "credit spellcheck off");
  } finally {
    global.Element = savedElement;
    global.document = savedDocument;
  }
});

// ── Figure-node rows (editor mode) ──────────────────────────────────────────

test("buildFigureRowViewModels keeps null apart from explicit blank", () => {
  const rows = AdminFigureCaptions.buildFigureRowViewModels([
    {
      pictureId: 9, src: "/uploads/x.jpg", caption: null, alt: "",
      credit: "Cr", align: "left", size: "800x600",
    },
    {
      pictureId: null, src: "/uploads/y.jpg", caption: "Cap", alt: null,
      credit: null, align: null, size: null,
    },
  ]);
  assert.strictEqual(rows[0].pictureId, 9);
  assert.strictEqual(rows[0].caption, null);
  assert.strictEqual(rows[0].alt, "");
  assert.strictEqual(rows[0].align, "left");
  assert.strictEqual(rows[0].size, "800x600");
  assert.strictEqual(rows[1].alt, null);
  assert.notStrictEqual(rows[0].altId, rows[1].altId);
});

test("editor mode edits figure nodes through the wrapper, alt and credit included", () => {
  function FakeElement(tag) {
    this.tag = tag;
    this.children = [];
    this.style = {};
    this.dataset = {};
    this.listeners = {};
    this.parentNode = null;
  }
  FakeElement.prototype.appendChild = function (c) {
    c.parentNode = this;
    this.children.push(c);
    return c;
  };
  FakeElement.prototype.removeChild = function (c) {
    this.children.splice(this.children.indexOf(c), 1);
  };
  FakeElement.prototype.setAttribute = function () {};
  FakeElement.prototype.addEventListener = function (type, fn) {
    (this.listeners[type] ||= []).push(fn);
  };
  Object.defineProperty(FakeElement.prototype, "firstChild", {
    get: function () { return this.children[0] || null; },
  });

  const figures = [{
    index: 0, pictureId: 9, src: "/uploads/x.jpg", caption: "Cap",
    alt: "Alt", credit: null, align: null, size: "800x600",
  }];
  const calls = { updated: [], removed: [] };
  const editor = {
    listFigures: () => figures,
    updateFigure: (index, updates) => { calls.updated.push([index, updates]); return true; },
    removeFigure: (index) => { calls.removed.push(index); figures.splice(index, 1); return true; },
    addChangeListener: () => {},
  };

  const savedElement = global.Element;
  const savedDocument = global.document;
  global.Element = FakeElement;
  global.document = { createElement: (tag) => new FakeElement(tag) };
  try {
    const container = new FakeElement("div");
    const panel = AdminFigureCaptions.mount(container, { editor });
    const list = container.children[0];
    const fields = list.children[0].children[1];
    const inputs = [];
    (function collect(node) {
      if (node.tag === "input") inputs.push(node);
      node.children.forEach(collect);
    })(fields);
    assert.deepEqual(inputs.map((input) => input.value), ["Cap", "Alt", ""]);
    assert.equal(inputs[1].spellcheck, true);

    inputs[1].value = "Better alt";
    inputs[1].listeners.change[0]();
    // Only the changed field is written: an untouched null credit keeps
    // inheriting instead of becoming an explicit blank.
    assert.deepEqual(calls.updated, [[0, { alt: "Better alt" }]]);

    inputs[2].value = "";
    inputs[2].listeners.change[0]();
    assert.deepEqual(calls.updated[1], [0, { credit: "" }]);

    const removeBtn = fields.children.find((c) => c.textContent === "Remove image");
    removeBtn.listeners.click[0]();
    assert.deepEqual(calls.removed, [0]);
    panel.rescan();
    assert.match(list.children[0].textContent, /No pictures/);
  } finally {
    global.Element = savedElement;
    global.document = savedDocument;
  }
});

// ── Textarea mode: alt/credit editing through the shortcode grammar ────────

test("buildRowViewModels keeps absent (null) apart from explicitly blank", () => {
  const rows = buildRowViewModels(
    '[figure src="/a.webp"]\n\n[figure src="/b.webp" caption="" alt="" credit="Cr"]',
  );
  assert.strictEqual(rows[0].caption, null);
  assert.strictEqual(rows[0].alt, null);
  assert.strictEqual(rows[0].credit, null);
  assert.strictEqual(rows[1].caption, "");
  assert.strictEqual(rows[1].alt, "");
  assert.strictEqual(rows[1].credit, "Cr");
  assert.notStrictEqual(rows[0].altId, rows[1].altId);
  assert.notStrictEqual(rows[0].creditId, rows[1].creditId);
});

test("textarea mode edits alt and credit in place, preserving the rest", async () => {
  const { makeDocument, collect, findByText } = require("./helpers/fake-dom.js");
  const fakeDocument = makeDocument();
  const textarea = fakeDocument.createElement("textarea");
  textarea.id = "body";
  textarea.value =
    'Before.\n\n[figure src="/a.webp" caption="Cap" alt="Old alt" credit="Old credit" align="right" size="640x960"]\n\nAfter.';
  const savedDocument = global.document;
  global.document = fakeDocument;
  try {
    const container = fakeDocument.createElement("div");
    AdminFigureCaptions.mount(container, { textareaId: "body" });

    const inputs = () =>
      collect(container, (el) => el.tag === "input");
    assert.deepStrictEqual(
      inputs().map((input) => input.value),
      ["Cap", "Old alt", "Old credit"],
    );

    const altInput = inputs()[1];
    altInput.value = "New alt";
    await altInput.fire("change");
    assert.strictEqual(
      textarea.value,
      'Before.\n\n[figure src="/a.webp" caption="Cap" alt="New alt" credit="Old credit" align="right" size="640x960"]\n\nAfter.',
    );

    // Clearing the caption is an explicit blank, not a dropped attribute.
    const captionInput = inputs()[0];
    captionInput.value = "";
    await captionInput.fire("change");
    assert.match(textarea.value, /caption=""/);
    assert.match(textarea.value, /credit="Old credit"/);

    const creditInput = inputs()[2];
    creditInput.value = "New credit";
    await creditInput.fire("change");
    assert.match(textarea.value, /credit="New credit"/);
    assert.match(textarea.value, /size="640x960"/);

    await findByText(container, "Remove image")[0].fire("click");
    assert.ok(!textarea.value.includes("[figure"));
    assert.match(container.children[0].children[0].textContent, /No pictures/);
  } finally {
    global.document = savedDocument;
  }
});

test("textarea mode with a missing text field is a visible error", () => {
  const { makeDocument } = require("./helpers/fake-dom.js");
  const savedDocument = global.document;
  global.document = makeDocument();
  try {
    const container = global.document.createElement("div");
    assert.strictEqual(
      AdminFigureCaptions.mount(container, { textareaId: "missing" }),
      null,
    );
    assert.equal(container.children[0].getAttribute("role"), "alert");
    assert.match(container.children[0].textContent, /could not load/);
  } finally {
    global.document = savedDocument;
  }
});
