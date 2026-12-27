// AdminFootnotesPanel tests — uses node:test + node:assert.
// Loads the real admin-footnotes-panel.js into a VM context with a minimal fake
// DOM (TEST-8): elements keep children, a dataset, and click listeners, which is
// all the panel uses.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const source = fs.readFileSync(
  path.resolve(__dirname, "..", "assets", "js", "admin-footnotes-panel.js"),
  "utf8",
);

function makeElement(tag) {
  var listeners = {};
  var el = {
    tag: tag,
    className: "",
    dataset: {},
    attrs: {},
    listeners: listeners,
    children: [],
    value: "",
    disabled: false,
    focused: false,
    parent: null,
    appendChild: function (child) {
      child.parent = this;
      this.children.push(child);
      return child;
    },
    setAttribute: function (name, value) {
      this.attrs[name] = value;
    },
    addEventListener: function (type, fn) {
      listeners[type] = fn;
    },
    focus: function () {
      this.focused = true;
    },
    // Bubbles like a real click: the listener on an ancestor sees the original target.
    click: function () {
      var target = this;
      for (var node = this; node; node = node.parent) {
        if (node.listeners.click) node.listeners.click({ target: target });
      }
    },
  };
  var text = "";
  Object.defineProperty(el, "textContent", {
    get: function () {
      return text;
    },
    set: function (v) {
      text = v;
      if (v === "") this.children = [];
    },
  });
  return el;
}

function makeSandbox() {
  var warnings = [];
  var sandbox = {
    window: {},
    document: { createElement: makeElement },
    console: { warn: function (msg) { warnings.push(msg); } },
  };
  vm.runInNewContext(source, sandbox);
  return { AdminFootnotesPanel: sandbox.window.AdminFootnotesPanel, warnings: warnings };
}

function buttonFor(li, action) {
  return li.children[2].children.find(function (b) {
    return b.dataset.action === action;
  });
}

describe("AdminFootnotesPanel.mount", () => {
  function fakeEditor(notes) {
    var calls = { inserted: [], updated: [], removed: [], listeners: [] };
    return {
      calls: calls,
      listFootnotes: function () {
        return notes.map(function (text, index) { return { index: index, text: text }; });
      },
      insertFootnote: function (text) { calls.inserted.push(text); notes.push(text); return true; },
      updateFootnote: function (index, text) {
        calls.updated.push([index, text]); notes[index] = text; return true;
      },
      removeFootnote: function (index) {
        calls.removed.push(index); notes.splice(index, 1); return true;
      },
      addChangeListener: function (fn) { calls.listeners.push(fn); },
    };
  }

  // Panel root children: [hint, list, newField, insertBtn, status].
  function editorParts(container) {
    var root = container.children[0];
    return {
      hint: root.children[0], list: root.children[1],
      newField: root.children[2], insertBtn: root.children[3],
      status: root.children[4],
    };
  }

  test("lists notes in document order with automatic numbers, no [fn:N] instruction", () => {
    var { AdminFootnotesPanel } = makeSandbox();
    var container = makeElement("div");
    var panel = AdminFootnotesPanel.mount(container, {
      editor: fakeEditor(["First", "Second"]),
    });
    var parts2 = editorParts(container);
    assert.match(parts2.hint.textContent, /Insert footnote/);
    assert.doesNotMatch(parts2.hint.textContent, /\[fn:/);
    assert.deepEqual(
      parts2.list.children.map(function (li) { return li.children[0].textContent; }),
      ["Footnote 1", "Footnote 2"]);
    assert.deepEqual(
      JSON.parse(JSON.stringify(panel.getFootnotes())),
      [{ content: "First" }, { content: "Second" }]);
  });

  test("Insert footnote inserts at the cursor through the editor", () => {
    var { AdminFootnotesPanel } = makeSandbox();
    var container = makeElement("div");
    var editor = fakeEditor([]);
    AdminFootnotesPanel.mount(container, { editor: editor });
    var parts2 = editorParts(container);
    parts2.newField.value = "A new note";
    parts2.insertBtn.click();
    assert.deepEqual(editor.calls.inserted, ["A new note"]);
    assert.equal(parts2.newField.value, "");
  });

  test("Save and Remove edit through the editor and renumber", () => {
    var { AdminFootnotesPanel } = makeSandbox();
    var container = makeElement("div");
    var notes = ["First", "Second"];
    var editor = fakeEditor(notes);
    AdminFootnotesPanel.mount(container, { editor: editor });
    var parts2 = editorParts(container);

    parts2.list.children[0].children[1].value = "First edited";
    buttonFor(parts2.list.children[0], "save").click();
    assert.deepEqual(editor.calls.updated, [[0, "First edited"]]);

    parts2 = editorParts(container);
    buttonFor(parts2.list.children[0], "remove").click();
    assert.deepEqual(editor.calls.removed, [0]);
    parts2 = editorParts(container);
    assert.deepEqual(
      parts2.list.children.map(function (li) { return li.children[0].textContent; }),
      ["Footnote 1"]);
    assert.equal(parts2.list.children[0].children[1].value, "Second");
  });

  test("note fields carry the 1000-character limit", () => {
    var { AdminFootnotesPanel } = makeSandbox();
    var container = makeElement("div");
    AdminFootnotesPanel.mount(container, { editor: fakeEditor(["A"]) });
    var parts2 = editorParts(container);
    assert.equal(parts2.list.children[0].children[1].maxLength, 1000);
    assert.equal(parts2.newField.maxLength, 1000);
  });

  test("a missing container or editor warns and returns null", () => {
    var { AdminFootnotesPanel, warnings } = makeSandbox();
    var container = makeElement("div");
    assert.equal(AdminFootnotesPanel.mount(null, { editor: fakeEditor([]) }), null);
    assert.equal(AdminFootnotesPanel.mount(container), null);
    assert.equal(container.children.length, 0);
    assert.equal(warnings.length, 2);
  });
});

describe("AdminFootnotesPanel.mountCard", () => {
  test("adds a titled card to the sidebar and mounts the panel in it", () => {
    var { AdminFootnotesPanel } = makeSandbox();
    var sidebar = makeElement("div");
    var editor = { listFootnotes: function () { return [{ index: 0, text: "A" }]; } };
    var panel = AdminFootnotesPanel.mountCard(sidebar, { editor: editor });
    var card = sidebar.children[0];
    assert.equal(card.className, "admin-form-card afn-card");
    assert.equal(card.children[0].textContent, "Footnotes");
    assert.deepEqual(JSON.parse(JSON.stringify(panel.getFootnotes())), [{ content: "A" }]);
  });
});
