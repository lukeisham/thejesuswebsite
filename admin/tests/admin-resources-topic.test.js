const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const SOURCE = fs.readFileSync(path.join(__dirname, "../assets/js/admin-resources-topic.js"), "utf8");

// Only what the module uses (TEST-8). Markup set through innerHTML is not
// parsed, so an id that exists only in such markup resolves to a stub.
function fakeElement(tag) {
  return {
    tag, children: [], listeners: {}, dataset: {}, style: {}, attributes: {},
    className: "", id: "", value: "", textContent: "",
    set innerHTML(_) { this.children = []; },
    appendChild(child) { this.children.push(child); return child; },
    append(...children) { this.children.push(...children); },
    insertBefore(child) { this.children.unshift(child); },
    setAttribute(name, value) { this.attributes[name] = value; },
    addEventListener(type, handler) { this.listeners[type] = handler; },
    all() { return this.children.flatMap((c) => [c, ...c.all()]); },
    querySelector(selector) {
      return this.all().find((c) => c.className.split(" ").includes(selector.slice(1))) ?? null;
    },
  };
}

async function loadPage(rows) {
  const main = fakeElement("main");
  const find = (id) => main.all().find((c) => c.id === id);
  vm.runInNewContext(SOURCE, {
    document: {
      body: { dataset: { resourceCategory: "ot-verses" } },
      querySelector: () => null,
      querySelector: () => null,
      createElement: fakeElement,
      getElementById: (id) => {
        if (id === "resources-content") return main;
        return find(id) ?? (id === "list-key-select" ? fakeElement("select") : null);
      },
    },
    window: { addEventListener() {} },
    AdminLayout: { injectSidebar() {} },
    AdminAuth: { requireSession: async () => true },
    AdminRanking: { init() {} },
    AdminLayout: { injectSidebar() {} },
    Admin: { api: { get: async () => rows } },
  });
  await new Promise(setImmediate);
  const byClass = (name) => main.all().filter((c) => c.className.split(" ").includes(name));
  return {
    titles: () => byClass("res-title").map((c) => c.value),
    states: () => byClass("btn-toggle-publish").map((c) => c.textContent),
    ids: () => byClass("draggable-row").map((c) => c.dataset.id),
    type(index, text) {
      const input = byClass("res-title")[index];
      input.value = text;
      input.listeners.input();
    },
    paste(text) {
      main.all().find((c) => c.tag === "textarea").value = text;
      byClass("btn-paste-add")[0].listeners.click();
    },
    publishAll: () => find("btn-publish-all").listeners.click(),
    error: () => find("global-error")?.textContent ?? "",
  };
}

const saved = { id: 7, item_type: "item", resource_title: "Saved", published_draft: 0 };

test("pasted lines become draft rows and typed text stays", async () => {
  const page = await loadPage([{ ...saved }]);
  page.type(0, "Edited but not saved");
  page.paste("Isaiah 53:5 | https://example.org/a | one | two\n\nMicah 5:2");
  assert.deepEqual(page.titles(), ["Edited but not saved", "Isaiah 53:5", "Micah 5:2"]);
  assert.deepEqual(page.states(), ["Draft", "Draft", "Draft"]);
  assert.deepEqual(page.ids(), [7, -1, -2]);
});

test("Publish All leaves a row from an evidence record as it is", async () => {
  const page = await loadPage([{ ...saved }, { ...saved, id: 8, evidence_id: 3 }]);
  page.publishAll();
  assert.deepEqual(page.states(), ["Published", "Draft"]);
});

test("a paste with no title adds nothing and says why", async () => {
  const page = await loadPage([]);
  page.paste("\n | https://example.org/a");
  assert.deepEqual(page.titles(), []);
  assert.match(page.error(), /Nothing to add/);
});
