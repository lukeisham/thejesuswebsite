// The diagram dashboard: a selected part or line is saved as the form shows it,
// and a refused save is reported.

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
const partSave = (root) => walk(root).filter((node) => node.textContent === "Save").at(-1);
const settle = () => new Promise((resolve) => setImmediate(resolve));

async function dashboard(savePart, saveSequence, parts = [], saveText) {
  globalThis.document = { createElement: fakeElement, getElementById: () => null };
  const { startDashboard } = await load("diagram-dashboard-page.js");
  const toasts = [];
  let handlers;
  const main = fakeElement("main");
  await startDashboard(main, {
    toast: (message, type) => toasts.push([message, type]),
    preview: (frame, given) => {
      handlers = given;
      return {
        show: () => {
          handlers.onParts(["fixed-1"]);
          handlers.onLines([
            { key: "title", words: "Invented title", parts: [] },
            { key: "line-a", words: "Invented first", parts: ["fixed-1"] },
            { key: "line-b", words: "Invented second", parts: ["fixed-1"] },
          ]);
        },
        select: () => {},
        selectLine: () => {},
        setMode: () => {},
      };
    },
    data: {
      listDiagrams: async () => [{ slug: "dating-diagram", title: "Invented diagram" }],
      listRecords: async () => [{ id: 7, title: "Invented record", published_draft: 0 }],
      loadDiagram: async () => ({ slug: "dating-diagram", parts, records: [{ element_key: "fixed-1", evidence_id: 7 }] }),
      loadPage: async () => "<html></html>",
      savePart,
      saveSequence,
      saveText,
    },
  });
  handlers.onSelect("fixed-1");
  return { main, toasts, handlers };
}

test("Save sends the selected part with its linked record", async () => {
  const sent = [];
  const { main, toasts } = await dashboard(async (...args) => {
    sent.push(args);
    return { slug: "dating-diagram", parts: [], records: [] };
  });
  assert.ok(find(main, "Invented record (draft)"));
  assert.equal(find(main, "Jerusalem, AD 30 (draft, not editable yet)").disabled, true);
  assert.equal(find(main, "Thematic (opens Arbor)").href, "arbor.html");
  partSave(main).listeners.click();
  await settle();
  assert.deepEqual(sent, [["dating-diagram", "fixed-1", { shape: "drawn", label_title: "", label_text: "", highlight: null, evidence_id: 7 }]]);
  assert.equal(toasts.at(-1)[1], "success");
});

test("a refused save shows the server's message", async () => {
  const { main, toasts } = await dashboard(async () => {
    throw new Error("Invented refusal");
  });
  partSave(main).listeners.click();
  await settle();
  assert.deepEqual(toasts.at(-1), ["The part was not saved: Invented refusal", "error"]);
});

test("the words card saves the chosen line, and Reset sends an empty body", async () => {
  const sent = [];
  const { main, handlers } = await dashboard(null, null, [], async (...args) => {
    sent.push(args);
    return { slug: "dating-diagram", parts: [], records: [] };
  });
  handlers.onLine("title");
  const box = walk(main).find((node) => node.attributes?.["aria-label"] === "Words of the line");
  assert.equal(box.value, "Invented title");
  box.value = "New words";
  // The part form has a Save of its own, after the words card.
  find(main, "Save").listeners.click();
  await settle();
  find(main, "Reset to the page's words").listeners.click();
  await settle();
  assert.deepEqual(sent, [["dating-diagram", "title", "New words"], ["dating-diagram", "title", ""]]);
});

test("a refused line shows the server's message", async () => {
  const { main, handlers, toasts } = await dashboard(null, null, [], async () => {
    throw new Error("Invented refusal");
  });
  handlers.onLine("title");
  find(main, "Save").listeners.click();
  await settle();
  assert.deepEqual(toasts.at(-1), ["The line was not saved: Invented refusal", "error"]);
});

test("a selected part offers its drawn lines, and saves only the changed one", async () => {
  const sent = [];
  const { main } = await dashboard(null, null, [], async (...args) => {
    sent.push(args);
    return { slug: "dating-diagram", parts: [], records: [] };
  });
  const box = walk(main).find((node) => node.tag === "input" && node.value === "Invented second");
  box.value = "New words";
  find(main, "Save words").listeners.click();
  await settle();
  assert.deepEqual(sent, [["dating-diagram", "line-b", "New words"]]);
});

test("Add to sequence puts the selected part after the saved steps", async () => {
  const sent = [];
  const parts = [
    { element_key: "second", shape: "drawn", step_number: 2 },
    { element_key: "first", shape: "drawn", step_number: 1 },
  ];
  const { main } = await dashboard(null, async (slug, steps) => {
    sent.push([slug, steps]);
    return { slug, parts, records: [] };
  }, parts);
  find(main, "Add to sequence").listeners.click();
  await settle();
  assert.deepEqual(sent, [["dating-diagram", ["first", "second", "fixed-1"]]]);
});

test("the preview names a part by its band, record or key, and boxes either way", async () => {
  const { partKey, boxBetween } = await load("diagram-dashboard-preview.js");
  const element = (attributes) => ({ getAttribute: (name) => attributes[name] ?? null });
  assert.equal(partKey(element({ "data-record": "birth", "data-key": "other" })), "birth");
  assert.equal(partKey(element({ "data-band": "band-ministry" })), "band-ministry");
  assert.deepEqual(boxBetween({ x: 10, y: 20 }, { x: 4, y: 30 }), { x: 4, y: 20, width: 6, height: 10 });
});
