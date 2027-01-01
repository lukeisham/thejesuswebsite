// The diagram dashboard: the selected part or line is saved as the panel shows
// it, with one Save, and a refused save is reported.

const { test } = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");
const { pathToFileURL } = require("url");

const load = (name) => import(pathToFileURL(path.join(__dirname, "..", "assets", "js", "admin-diagrams", name)).href);

function fakeElement(tag) {
  return {
    tag,
    children: [],
    attributes: {},
    listeners: {},
    value: "",
    textContent: "",
    addEventListener(type, listener) { this.listeners[type] = listener; },
    setAttribute(name, value) { this.attributes[name] = value; },
    getAttribute(name) { return this.attributes[name] ?? null; },
    append(...nodes) { this.children.push(...nodes); },
    replaceChildren(...nodes) { this.children = nodes; },
  };
}

const walk = (node) => [node, ...(node.children ?? []).flatMap(walk)];
const find = (root, text) => walk(root).find((node) => node.textContent === text);
const settle = () => new Promise((resolve) => setImmediate(resolve));

// The control inside the label whose words are `text`.
const control = (root, text) =>
  walk(root).find((node) => node.tag === "label" && node.children[0].textContent === text)?.children[1];
const type = (box, value) => {
  box.value = value;
  box.listeners.input();
};
const click = async (root, text) => {
  find(root, text).listeners.click();
  await settle();
};

const LINES = [
  { key: "heading", words: "Invented heading", parts: [], inKey: false },
  { key: "bar", words: "Invented bar", parts: ["a-bar"], inKey: false },
  { key: "point", words: "Invented point", parts: ["fixed-1"], inKey: false },
  { key: "key-title", words: "Invented census.", parts: ["fixed-1"], inKey: true },
  { key: "key-text", words: "Invented account", parts: ["fixed-1"], inKey: true },
];

async function dashboard({ parts = [], ask = () => true, ...requests } = {}) {
  globalThis.document = { createElement: fakeElement, getElementById: () => null };
  const { startDashboard } = await load("diagram-dashboard-page.js");
  const toasts = [];
  let handlers;
  const main = fakeElement("main");
  const answer = { slug: "dating-diagram", parts, records: [{ element_key: "a-bar", evidence_id: 7 }] };
  await startDashboard(main, {
    toast: (message, kind) => toasts.push([message, kind]),
    ask,
    preview: (frame, given) => {
      handlers = given;
      return {
        show: () => {
          handlers.onParts(["a-bar", "fixed-1", "band-ministry"]);
          handlers.onLines(LINES);
        },
        select: () => {},
        setMode: () => {},
      };
    },
    data: {
      listDiagrams: async () => [{ slug: "dating-diagram", title: "Invented diagram" }],
      listRecords: async () => [{ id: 7, title: "Invented record", published_draft: 0 }],
      loadDiagram: async () => answer,
      loadPage: async () => "<html></html>",
      ...requests,
    },
  });
  return { main, toasts, handlers };
}

test("a selected part is named by its words, and its pop-up is edited once", async () => {
  const { main, handlers } = await dashboard();
  handlers.onSelect("fixed-1", null);
  assert.ok(find(main, "You are editing"));
  assert.ok(find(main, "Part of the drawing · fixed-1"));
  assert.ok(find(main, "Invented census"));
  assert.equal(control(main, "Line 1").value, "Invented point");
  assert.equal(control(main, "Pop-up title").value, "Invented census.");
  assert.equal(control(main, "Pop-up text").value, "Invented account");
  assert.equal(walk(main).filter((node) => node.textContent === "Pop-up title").length, 1);
  assert.ok(find(main, "Shading: ministry"), "a part with no words is named by its key");
});

test("Save sends only the changed lines, and no part when no setting changed", async () => {
  const sent = [];
  const { main, handlers } = await dashboard({
    saveText: async (...args) => sent.push(args) && { slug: "dating-diagram", parts: [], records: [] },
    savePart: async () => assert.fail("no setting changed"),
  });
  handlers.onSelect("fixed-1", "key-text");
  assert.equal(find(main, "Save changes").disabled, true);
  type(control(main, "Pop-up text"), "New words");
  assert.equal(find(main, "Save changes").disabled, false);
  await click(main, "Save changes");
  assert.deepEqual(sent, [["dating-diagram", "key-text", "New words"]]);
});

test("a part with no key words takes a pop-up, saved with its record", async () => {
  const sent = [];
  const { main, handlers, toasts } = await dashboard({
    savePart: async (...args) => sent.push(args) && { slug: "dating-diagram", parts: [], records: [] },
  });
  handlers.onSelect("a-bar", null);
  assert.ok(find(main, "Invented record (draft)"));
  type(control(main, "Pop-up title"), "Invented title");
  await click(main, "Save changes");
  assert.deepEqual(sent, [
    ["dating-diagram", "a-bar", { shape: "drawn", label_title: "Invented title", label_text: "", highlight: null, evidence_id: 7 }],
  ]);
  assert.equal(toasts.at(-1)[1], "success");
});

test("a loose line is saved and restored on its own", async () => {
  const sent = [];
  const { main, handlers } = await dashboard({
    saveText: async (...args) => sent.push(args) && { slug: "dating-diagram", parts: [], records: [] },
  });
  handlers.onLine("heading");
  type(control(main, "Words"), "New heading");
  await click(main, "Save changes");
  await click(main, "Restore");
  assert.deepEqual(sent, [["dating-diagram", "heading", "New heading"], ["dating-diagram", "heading", ""]]);
});

test("a refused save shows the server's message", async () => {
  const { main, handlers, toasts } = await dashboard({
    saveText: async () => {
      throw new Error("Invented refusal");
    },
  });
  handlers.onLine("heading");
  type(control(main, "Words"), "New heading");
  await click(main, "Save changes");
  assert.deepEqual(toasts.at(-1), ["The change was not saved: Invented refusal", "error"]);
});

test("unsaved typing is kept unless the admin agrees to discard it", async () => {
  let agree = false;
  const { main, handlers } = await dashboard({ ask: () => agree });
  handlers.onLine("heading");
  type(control(main, "Words"), "Half typed");
  handlers.onSelect("fixed-1", null);
  handlers.onLines(LINES);
  assert.equal(control(main, "Words").value, "Half typed");
  agree = true;
  handlers.onSelect("fixed-1", null);
  assert.equal(control(main, "Line 1").value, "Invented point");
});

test("the finder searches the names and words of parts and loose lines", async () => {
  const { main } = await dashboard();
  const search = walk(main).find((node) => node.attributes?.["aria-label"] === "Search parts and words");
  type(search, "account");
  assert.ok(find(main, "Invented census"));
  assert.equal(find(main, "Invented heading"), undefined);
});

test("Add to sequence puts the selected part after the saved steps", async () => {
  const sent = [];
  const parts = [
    { element_key: "second", shape: "drawn", step_number: 2 },
    { element_key: "first", shape: "drawn", step_number: 1 },
  ];
  const { main, handlers } = await dashboard({
    parts,
    saveSequence: async (slug, steps) => sent.push([slug, steps]) && { slug, parts, records: [] },
  });
  handlers.onSelect("fixed-1", null);
  await click(main, "Add to sequence");
  assert.deepEqual(sent, [["dating-diagram", ["first", "second", "fixed-1"]]]);
});

test("the preview names a part by its band, record or key, and boxes either way", async () => {
  const { partKey, boxBetween } = await load("diagram-dashboard-preview.js");
  const element = (attributes) => ({ getAttribute: (name) => attributes[name] ?? null });
  assert.equal(partKey(element({ "data-record": "birth", "data-key": "other" })), "birth");
  assert.equal(partKey(element({ "data-band": "band-ministry" })), "band-ministry");
  assert.deepEqual(boxBetween({ x: 10, y: 20 }, { x: 4, y: 30 }), { x: 4, y: 20, width: 6, height: 10 });
});
