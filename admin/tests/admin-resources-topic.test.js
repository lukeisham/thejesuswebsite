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
    className: "", id: "", value: "", textContent: "", parent: null, disabled: false, checked: false,
    get classList() {
      return {
        toggle: (name, on) => {
          const rest = this.className.split(" ").filter((c) => c && c !== name);
          this.className = (on ? [...rest, name] : rest).join(" ");
        },
      };
    },
    closest(selector) {
      return this.className.split(" ").includes(selector.slice(1)) ? this : this.parent?.closest(selector) ?? null;
    },
    set innerHTML(_) { this.children = []; },
    appendChild(child) { child.parent = this; this.children.push(child); return child; },
    append(...children) { children.forEach((child) => { child.parent = this; }); this.children.push(...children); },
    insertBefore(child) { this.children.unshift(child); },
    setAttribute(name, value) { this.attributes[name] = value; },
    addEventListener(type, handler) { this.listeners[type] = handler; },
    all() { return this.children.flatMap((c) => [c, ...c.all()]); },
    querySelector(selector) {
      return this.all().find((c) => c.className.split(" ").includes(selector.slice(1))) ?? null;
    },
    querySelectorAll(selector) {
      return this.all().filter((c) => c.className.split(" ").includes(selector.slice(1)));
    },
  };
}

async function loadPage(rows, category = "ot-verses", labels = []) {
  const main = fakeElement("main");
  const find = (id) => main.all().find((c) => c.id === id);
  const calls = [];
  vm.runInNewContext(SOURCE, {
    document: {
      body: { dataset: { resourceCategory: category } },
      querySelector: () => null,
      querySelectorAll: () => main.all().filter((c) => c.className.split(" ").includes("draggable-row")),
      createElement: fakeElement,
      getElementById: (id) => {
        if (id === "resources-content") return main;
        return find(id) ?? (id === "list-key-select" ? fakeElement("select") : null);
      },
    },
    window: { addEventListener() {} },
    AdminAuth: { requireSession: async () => true },
    AdminRanking: { init() {} },
    AdminLayout: { injectSidebar() {} },
    Admin: {
      api: {
        get: async (url) => (url.startsWith("/map-labels") ? labels : rows),
        put: async (url, body) => { calls.push({ method: "put", url, body }); },
        post: async (url, body) => { calls.push({ method: "post", url, body }); return { id: 99 }; },
      },
      publishItem: async (type, id) => { calls.push({ method: "publish", url: `${type}/${id}` }); },
      unpublishItem: async (type, id) => { calls.push({ method: "unpublish", url: `${type}/${id}` }); },
    },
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
    addItem() {
      find("btn-add-item").listeners.click();
    },
    placeRecords: () => byClass("place-record").map((c) => c.textContent),
    labelStates: () => byClass("place-label-state").map((c) => c.textContent),
    publishAll: () => find("btn-publish-all").listeners.click(),
    spellchecks: () => ({
      title: byClass("res-title")[0].spellcheck,
      url: byClass("res-url")[0].spellcheck,
      description: byClass("res-desc")[0].spellcheck,
      paste: main.all().find((c) => c.tag === "textarea").spellcheck,
    }),
    error: () => find("global-error")?.textContent ?? "",
    calls,
    async toggle(index) {
      const button = byClass("btn-toggle-publish")[index];
      // A real dataset holds text; this fake keeps the number that was set.
      const row = button.closest(".draggable-row");
      row.dataset.id = String(row.dataset.id);
      await find("resource-list").listeners.click({ target: button, preventDefault() {} });
    },
    async saveAll() {
      find("btn-save-all").listeners.click();
      await new Promise(setImmediate);
    },
  };
}

const saved = { id: 7, item_type: "item", resource_title: "Saved", published_draft: 0 };

test("pasted lines become draft rows and typed text stays", async () => {
  const page = await loadPage([{ ...saved }]);
  page.type(0, "Edited but not saved");
  page.paste("Isaiah 53:5 | https://example.org/a | one | two\n\nMicah 5:2");
  assert.deepEqual(page.titles(), ["Edited but not saved", "Isaiah 53:5", "Micah 5:2"]);
  assert.deepEqual(page.states(), ["Publish", "Publish", "Publish"]);
  assert.deepEqual(page.ids(), [7, -1, -2]);
});

test("Publish All leaves a row from an evidence record as it is", async () => {
  const page = await loadPage([{ ...saved }, { ...saved, id: 8, evidence_id: 3 }]);
  await page.publishAll();
  assert.deepEqual(page.states(), ["Unpublish", "Publish"]);
  assert.deepEqual(page.calls, [{ method: "publish", url: "resources/7" }]);
});

test("the row button publishes and unpublishes at once, and Save All sends no state", async () => {
  const page = await loadPage([{ ...saved }]);
  await page.toggle(0);
  await page.toggle(0);
  assert.deepEqual(page.calls.map((call) => call.method), ["publish", "unpublish"]);

  await page.saveAll();
  const put = page.calls.find((call) => call.method === "put");
  assert.equal(put.url, "/resources/7");
  assert.ok(!("published_draft" in put.body));
});

test("a paste with no title adds nothing and says why", async () => {
  const page = await loadPage([]);
  page.paste("\n | https://example.org/a");
  assert.deepEqual(page.titles(), []);
  assert.match(page.error(), /Nothing to add/);
});

test("the Places page lists place records read-only and marks those with no map label", async () => {
  const page = await loadPage(
    [
      { evidence_id: 1, resource_title: "Bethlehem", pleiades_number: null },
      { evidence_id: 2, resource_title: "Invented spring", pleiades_number: "5" },
      { evidence_id: 3, resource_title: "Invented hill", pleiades_number: null },
    ],
    "places",
    [{ popular_name: "bethlehem" }, { popular_name: "Other", pleiades_number: "5" }],
  );
  assert.deepEqual(page.placeRecords(), ["Bethlehem", "Invented spring", "Invented hill"]);
  assert.deepEqual(page.labelStates(), ["Yes", "Yes", "No map label"]);
  assert.deepEqual(page.ids(), []);
});

test("the browser checks spelling in the prose boxes only", async () => {
  const page = await loadPage([{ ...saved }]);
  assert.deepEqual(page.spellchecks(), { title: true, url: false, description: true, paste: false });
});
