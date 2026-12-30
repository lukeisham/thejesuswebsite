// AdminFootnotesPanel tests — uses node:test + node:assert.
// Loads the real admin-footnotes-panel.js into a VM context with a minimal fake
// DOM (TEST-8): elements keep children, a dataset, and click listeners, which is
// all the panel uses. The API is a hand-built fake of window.AdminHttp, so no
// request leaves the test (TEST-4).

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

// The panel's async work (shared notes load, share, edit) finishes within one macrotask.
function flush() {
  return new Promise(function (resolve) { setImmediate(resolve); });
}

function response(status, body, headers) {
  var fields = headers || {};
  return {
    ok: status >= 200 && status < 300,
    status: status,
    headers: { get: function (name) { return fields[name] ?? null; } },
    json: async function () { return body; },
  };
}

// Records each call and answers from the routes given. A route is a function
// of the request, returning a response, or throwing to model a network error.
function fakeHttp(routes) {
  var calls = [];
  function answer(method, url, body) {
    calls.push({ method: method, url: url, body: body });
    var route = routes[method + " " + url] || routes[url];
    if (!route) throw new Error("no fake route for " + method + " " + url);
    return route({ method: method, url: url, body: body });
  }
  return {
    calls: calls,
    request: async function (url, options) {
      var method = (options && options.method) || "GET";
      var body = options && options.body ? JSON.parse(options.body) : undefined;
      return answer(method, url, body);
    },
    postJson: async function (url, body) {
      return answer("POST", url, body);
    },
  };
}

function makeSandbox(extraWindow) {
  var warnings = [];
  var sandbox = {
    window: Object.assign({}, extraWindow || {}),
    document: { createElement: makeElement },
    console: {
      warn: function (msg) { warnings.push(msg); },
      error: function () {},
    },
  };
  vm.runInNewContext(source, sandbox);
  return {
    AdminFootnotesPanel: sandbox.window.AdminFootnotesPanel,
    warnings: warnings,
  };
}

function buttonFor(li, action) {
  return li.children[2].children.find(function (b) {
    return b.dataset.action === action;
  });
}

// Panel root children: [hint, list, newField, insertBtn, sharedRow, status].
function editorParts(container) {
  var root = container.children[0];
  var sharedRow = root.children[4];
  return {
    hint: root.children[0],
    list: root.children[1],
    newField: root.children[2],
    insertBtn: root.children[3],
    sharedSelect: sharedRow.children[0],
    insertSharedBtn: sharedRow.children[1],
    status: root.children[5],
  };
}

function noteTexts(parts2) {
  return parts2.list.children.map(function (li) { return li.children[0].textContent; });
}

// An editor handle over notes held as {text, noteId}. Strings are accepted for plain notes.
function fakeEditor(initial) {
  var notes = initial.map(function (n) {
    return typeof n === "string" ? { text: n, noteId: null } : { text: n.text, noteId: n.noteId ?? null };
  });
  var calls = {
    inserted: [], updated: [], removed: [], linked: [], sharedSet: [], listeners: [],
  };
  return {
    calls: calls,
    listFootnotes: function () {
      return notes.map(function (note, index) {
        return { index: index, text: note.text, noteId: note.noteId };
      });
    },
    insertFootnote: function (text, noteId) {
      calls.inserted.push([text, noteId ?? null]);
      notes.push({ text: text, noteId: noteId ?? null });
      return true;
    },
    updateFootnote: function (index, text) {
      calls.updated.push([index, text]);
      var before = notes[index];
      notes[index] = { text: text, noteId: before.text === text ? before.noteId : null };
      return true;
    },
    removeFootnote: function (index) {
      calls.removed.push(index);
      notes.splice(index, 1);
      return true;
    },
    linkFootnote: function (index, noteId, sharedText) {
      calls.linked.push([index, noteId, sharedText]);
      if (notes[index].text !== sharedText) return false;
      notes[index].noteId = noteId;
      return true;
    },
    setSharedFootnoteText: function (noteId, text) {
      calls.sharedSet.push([noteId, text]);
      var changed = 0;
      notes.forEach(function (note) {
        if (note.noteId === noteId) { note.text = text; changed++; }
      });
      return changed;
    },
    addChangeListener: function (fn) { calls.listeners.push(fn); },
    notes: notes,
  };
}

const SHARED = [{ id: 5, text: "Shared note." }];

describe("AdminFootnotesPanel.mount", () => {
  test("lists notes in document order with automatic numbers, no [fn:N] instruction", async () => {
    var { AdminFootnotesPanel } = makeSandbox({
      AdminHttp: fakeHttp({ "/api/footnote-notes": () => response(200, []) }),
    });
    var container = makeElement("div");
    var panel = AdminFootnotesPanel.mount(container, {
      editor: fakeEditor(["First", "Second"]),
    });
    await flush();
    var parts2 = editorParts(container);
    assert.match(parts2.hint.textContent, /Insert footnote/);
    assert.doesNotMatch(parts2.hint.textContent, /\[fn:/);
    assert.deepEqual(noteTexts(parts2), ["Footnote 1", "Footnote 2"]);
    assert.deepEqual(
      JSON.parse(JSON.stringify(panel.getFootnotes())),
      [{ content: "First" }, { content: "Second" }]);
  });

  test("Insert footnote inserts at the cursor through the editor", async () => {
    var { AdminFootnotesPanel } = makeSandbox({
      AdminHttp: fakeHttp({ "/api/footnote-notes": () => response(200, []) }),
    });
    var container = makeElement("div");
    var editor = fakeEditor([]);
    AdminFootnotesPanel.mount(container, { editor: editor });
    await flush();
    var parts2 = editorParts(container);
    parts2.newField.value = "A new note";
    parts2.insertBtn.click();
    assert.deepEqual(editor.calls.inserted, [["A new note", null]]);
    assert.equal(parts2.newField.value, "");
  });

  test("Save and Remove edit through the editor and renumber", async () => {
    var { AdminFootnotesPanel } = makeSandbox({
      AdminHttp: fakeHttp({ "/api/footnote-notes": () => response(200, []) }),
    });
    var container = makeElement("div");
    var editor = fakeEditor(["First", "Second"]);
    AdminFootnotesPanel.mount(container, { editor: editor });
    await flush();
    var parts2 = editorParts(container);

    parts2.list.children[0].children[1].value = "First edited";
    buttonFor(parts2.list.children[0], "save").click();
    assert.deepEqual(editor.calls.updated, [[0, "First edited"]]);

    parts2 = editorParts(container);
    buttonFor(parts2.list.children[0], "remove").click();
    assert.deepEqual(editor.calls.removed, [0]);
    parts2 = editorParts(container);
    assert.deepEqual(noteTexts(parts2), ["Footnote 1"]);
    assert.equal(parts2.list.children[0].children[1].value, "Second");
  });

  test("note fields carry the 1000-character limit", async () => {
    var { AdminFootnotesPanel } = makeSandbox({
      AdminHttp: fakeHttp({ "/api/footnote-notes": () => response(200, []) }),
    });
    var container = makeElement("div");
    AdminFootnotesPanel.mount(container, { editor: fakeEditor(["A"]) });
    await flush();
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

describe("AdminFootnotesPanel shared notes", () => {
  test("the picker lists saved notes and inserts the chosen one with its noteId", async () => {
    var { AdminFootnotesPanel } = makeSandbox({
      AdminHttp: fakeHttp({ "/api/footnote-notes": () => response(200, SHARED) }),
    });
    var container = makeElement("div");
    var editor = fakeEditor([]);
    AdminFootnotesPanel.mount(container, { editor: editor });
    await flush();
    var parts2 = editorParts(container);
    assert.deepEqual(parts2.sharedSelect.children.map(function (o) { return o.value; }), ["", "5"]);
    assert.equal(parts2.sharedSelect.disabled, false);

    parts2.sharedSelect.value = "5";
    parts2.insertSharedBtn.click();
    assert.deepEqual(editor.calls.inserted, [["Shared note.", 5]]);
    assert.match(editorParts(container).status.textContent, /Shared note inserted/);
  });

  test("a failed notes list shows an error and ordinary footnotes still work", async () => {
    var { AdminFootnotesPanel, warnings } = makeSandbox({
      AdminHttp: fakeHttp({
        "/api/footnote-notes": () => { throw new Error("Could not reach the server."); },
      }),
    });
    var container = makeElement("div");
    var editor = fakeEditor(["Plain"]);
    AdminFootnotesPanel.mount(container, { editor: editor });
    await flush();
    var parts2 = editorParts(container);
    assert.match(parts2.status.textContent, /Shared notes could not be loaded/);
    assert.equal(parts2.sharedSelect.disabled, true);
    assert.equal(parts2.insertSharedBtn.disabled, true);
    assert.equal(warnings.length >= 1, true);

    parts2.newField.value = "Still works";
    parts2.insertBtn.click();
    assert.deepEqual(editor.calls.inserted, [["Still works", null]]);
    assert.deepEqual(noteTexts(editorParts(container)), ["Footnote 1", "Footnote 2"]);
  });

  test("a bad status from the notes list is an error, not an empty picker", async () => {
    var { AdminFootnotesPanel } = makeSandbox({
      AdminHttp: fakeHttp({ "/api/footnote-notes": () => response(500, { error: {} }) }),
    });
    var container = makeElement("div");
    AdminFootnotesPanel.mount(container, { editor: fakeEditor([]) });
    await flush();
    assert.match(editorParts(container).status.textContent, /could not be loaded/);
  });

  test("Share posts the footnote text and links this footnote to the new note", async () => {
    var http = fakeHttp({
      "/api/footnote-notes": () => response(200, []),
      "POST /api/footnote-notes": () => response(201, { note: { id: 9, text: "Plain." }, recordsChanged: 2 }),
    });
    var { AdminFootnotesPanel } = makeSandbox({ AdminHttp: http });
    var container = makeElement("div");
    var editor = fakeEditor(["Plain."]);
    AdminFootnotesPanel.mount(container, { editor: editor });
    await flush();
    buttonFor(editorParts(container).list.children[0], "share").click();
    await flush();
    assert.deepEqual(JSON.parse(JSON.stringify(http.calls.find((c) => c.method === "POST").body)), { text: "Plain." });
    assert.deepEqual(editor.calls.linked, [[0, 9, "Plain."]]);
    var parts2 = editorParts(container);
    assert.equal(parts2.list.children[0].children[0].textContent, "Footnote 1 · Shared note");
    assert.ok(buttonFor(parts2.list.children[0], "edit-shared"));
    assert.equal(buttonFor(parts2.list.children[0], "share"), undefined);
    assert.match(parts2.status.textContent, /is now a shared note. 2 record\(s\) changed/);
  });

  test("a failed Share leaves the footnote ordinary and says so", async () => {
    var http = fakeHttp({
      "/api/footnote-notes": () => response(200, []),
      "POST /api/footnote-notes": () => response(500, { error: {} }),
    });
    var { AdminFootnotesPanel } = makeSandbox({ AdminHttp: http });
    var container = makeElement("div");
    var editor = fakeEditor(["Plain."]);
    AdminFootnotesPanel.mount(container, { editor: editor });
    await flush();
    buttonFor(editorParts(container).list.children[0], "share").click();
    await flush();
    assert.deepEqual(editor.calls.linked, []);
    assert.match(editorParts(container).status.textContent, /still an ordinary footnote/);
  });

  test("Edit everywhere asks first and sends nothing when the user says no", async () => {
    var http = fakeHttp({ "/api/footnote-notes": () => response(200, SHARED) });
    var asked = [];
    var { AdminFootnotesPanel } = makeSandbox({
      AdminHttp: http,
      confirm: function (message) { asked.push(message); return false; },
    });
    var container = makeElement("div");
    var editor = fakeEditor([{ text: "Shared note.", noteId: 5 }]);
    AdminFootnotesPanel.mount(container, { editor: editor });
    await flush();
    var parts2 = editorParts(container);
    assert.match(parts2.list.children[0].children[0].textContent, /Shared note/);
    parts2.list.children[0].children[1].value = "Corrected.";
    buttonFor(parts2.list.children[0], "edit-shared").click();
    await flush();
    assert.equal(asked.length, 1);
    assert.match(asked[0], /every record that uses this shared note/);
    assert.equal(http.calls.filter((c) => c.method === "PUT").length, 0);
    assert.deepEqual(editor.calls.sharedSet, []);
  });

  test("Edit everywhere PUTs the text and updates every linked footnote here", async () => {
    var http = fakeHttp({
      "/api/footnote-notes": () => response(200, SHARED),
      "PUT /api/footnote-notes/5": () => response(200, { note: { id: 5, text: "Corrected." }, recordsChanged: 3 }),
    });
    var { AdminFootnotesPanel } = makeSandbox({
      AdminHttp: http,
      confirm: function () { return true; },
    });
    var container = makeElement("div");
    var editor = fakeEditor([{ text: "Shared note.", noteId: 5 }, "Plain", { text: "Shared note.", noteId: 5 }]);
    AdminFootnotesPanel.mount(container, { editor: editor });
    await flush();
    var parts2 = editorParts(container);
    parts2.list.children[0].children[1].value = "Corrected.";
    buttonFor(parts2.list.children[0], "edit-shared").click();
    await flush();
    var put = http.calls.find((c) => c.method === "PUT");
    assert.equal(put.url, "/api/footnote-notes/5");
    assert.deepEqual(put.body, { text: "Corrected." });
    assert.deepEqual(editor.calls.sharedSet, [[5, "Corrected."]]);
    assert.match(editorParts(container).status.textContent, /updated in 3 record\(s\); 2 footnote\(s\) here changed/);
  });

  test("a failed Edit everywhere changes nothing here", async () => {
    var http = fakeHttp({
      "/api/footnote-notes": () => response(200, SHARED),
      "PUT /api/footnote-notes/5": () => response(500, { error: {} }),
    });
    var { AdminFootnotesPanel } = makeSandbox({
      AdminHttp: http,
      confirm: function () { return true; },
    });
    var container = makeElement("div");
    var editor = fakeEditor([{ text: "Shared note.", noteId: 5 }]);
    AdminFootnotesPanel.mount(container, { editor: editor });
    await flush();
    var parts2 = editorParts(container);
    parts2.list.children[0].children[1].value = "Corrected.";
    buttonFor(parts2.list.children[0], "edit-shared").click();
    await flush();
    assert.deepEqual(editor.calls.sharedSet, []);
    assert.match(editorParts(container).status.textContent, /Nothing changed/);
  });

  test("a public-page failure after Edit everywhere says the pages update at the next deploy", async () => {
    var http = fakeHttp({
      "/api/footnote-notes": () => response(200, SHARED),
      "PUT /api/footnote-notes/5": () => response(200,
        { note: { id: 5, text: "Corrected." }, recordsChanged: 1 },
        { "X-Public-Page": "failed" }),
    });
    var { AdminFootnotesPanel } = makeSandbox({
      AdminHttp: http,
      confirm: function () { return true; },
    });
    var container = makeElement("div");
    AdminFootnotesPanel.mount(container, { editor: fakeEditor([{ text: "Shared note.", noteId: 5 }]) });
    await flush();
    var parts2 = editorParts(container);
    parts2.list.children[0].children[1].value = "Corrected.";
    buttonFor(parts2.list.children[0], "edit-shared").click();
    await flush();
    assert.match(editorParts(container).status.textContent, /update at the next deploy/);
  });

  test("Save on a shared footnote whose text changed says it is no longer shared", async () => {
    var { AdminFootnotesPanel } = makeSandbox({
      AdminHttp: fakeHttp({ "/api/footnote-notes": () => response(200, SHARED) }),
    });
    var container = makeElement("div");
    var editor = fakeEditor([{ text: "Shared note.", noteId: 5 }]);
    AdminFootnotesPanel.mount(container, { editor: editor });
    await flush();
    var parts2 = editorParts(container);
    parts2.list.children[0].children[1].value = "Its own text.";
    buttonFor(parts2.list.children[0], "save").click();
    assert.match(editorParts(container).status.textContent, /no longer shared/);
    assert.equal(editor.notes[0].noteId, null);
  });

  test("the shared label and Edit everywhere show only on a shared footnote", async () => {
    var { AdminFootnotesPanel } = makeSandbox({
      AdminHttp: fakeHttp({ "/api/footnote-notes": () => response(200, SHARED) }),
    });
    var container = makeElement("div");
    AdminFootnotesPanel.mount(container, {
      editor: fakeEditor([{ text: "Shared note.", noteId: 5 }, "Plain"]),
    });
    await flush();
    var list = editorParts(container).list;
    assert.equal(list.children[0].children[0].textContent, "Footnote 1 · Shared note");
    assert.ok(buttonFor(list.children[0], "edit-shared"));
    assert.equal(list.children[1].children[0].textContent, "Footnote 2");
    assert.ok(buttonFor(list.children[1], "share"));
    assert.equal(buttonFor(list.children[1], "edit-shared"), undefined);
  });
});

describe("AdminFootnotesPanel.mountCard", () => {
  test("adds a titled card to the sidebar and mounts the panel in it", async () => {
    var { AdminFootnotesPanel } = makeSandbox({
      AdminHttp: fakeHttp({ "/api/footnote-notes": () => response(200, []) }),
    });
    var sidebar = makeElement("div");
    var editor = { listFootnotes: function () { return [{ index: 0, text: "A", noteId: null }]; } };
    var panel = AdminFootnotesPanel.mountCard(sidebar, { editor: editor });
    var card = sidebar.children[0];
    assert.equal(card.className, "admin-form-card afn-card");
    assert.equal(card.children[0].textContent, "Footnotes");
    assert.deepEqual(JSON.parse(JSON.stringify(panel.getFootnotes())), [{ content: "A" }]);
  });
});
