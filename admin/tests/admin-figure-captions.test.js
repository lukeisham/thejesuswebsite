// AdminFigureCaptions unit tests
// Run with: node --test admin/tests/admin-figure-captions.test.js
// Covers createDebouncer, buildFigureRowViewModels, and
// the caption/alt/credit inputs that mount() builds, run against a small
// fake DOM. Only the field the author changed is written back, so an
// untouched null stays null and clearing a field is an explicit blank.

const test = require("node:test");
const assert = require("node:assert");

const AdminFigureCaptions = require("../assets/js/admin-figure-captions.js");

const { createDebouncer } = AdminFigureCaptions;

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

  var editor = {
    listFigures: function () {
      return [{ src: "/a.webp", caption: "One", alt: null, credit: null, align: null }];
    },
  };
  var savedElement = global.Element;
  var savedDocument = global.document;
  global.Element = FakeElement;
  global.document = {
    getElementById: function () {
      return null;
    },
    createElement: function (tag) {
      return new FakeElement(tag);
    },
  };

  try {
    var container = new FakeElement("div");
    AdminFigureCaptions.mount(container, { editor: editor });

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

// ── Figure-node rows ──────────────────────────────────────────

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

test("mount edits figure nodes through the wrapper, alt and credit included", () => {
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

