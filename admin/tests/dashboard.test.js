// Admin dashboard unit tests — uses node:test + node:assert.
// Runs admin/assets/js/dashboard.js, which admin/index.html loads, in a vm
// with a hand-built fake DOM. The filter behaviour is not run here, so a change
// to it needs a check in the browser.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const dashboardPath = path.resolve(
  __dirname,
  "..",
  "assets",
  "js",
  "dashboard.js",
);
const dashboardSource = fs.readFileSync(dashboardPath, "utf8");

function makeSandbox() {
  const listeners = {};
  const sandbox = {
    window: {},
    document: {
      addEventListener: function (type, handler) {
        listeners[type] = handler;
      },
      getElementById: function () {
        return null;
      },
      createElement: function () {
        return {
          className: "",
          style: {},
          setAttribute: function () {},
          appendChild: function () {},
          addEventListener: function () {},
        };
      },
    },
    console: { error: function () {} },
  };
  sandbox.window.document = sandbox.document;
  return sandbox;
}

const sandbox = makeSandbox();
vm.runInNewContext(dashboardSource, sandbox);
const Dashboard = sandbox.window.AdminDashboard;

describe("dashboard: TYPE_LABELS", function () {
  test("maps every known content type to a human label", function () {
    assert.equal(Dashboard.TYPE_LABELS.evidence, "Evidence");
    assert.equal(Dashboard.TYPE_LABELS.essays, "Essay");
    assert.equal(Dashboard.TYPE_LABELS.responses, "Response");
    assert.equal(Dashboard.TYPE_LABELS.historiography, "Historiography");
    assert.equal(Dashboard.TYPE_LABELS["blog-posts"], "Blog Post");
    assert.equal(Dashboard.TYPE_LABELS.collections, "Collection");
    assert.equal(Dashboard.TYPE_LABELS.resources, "Resource");
    assert.equal(
      Dashboard.TYPE_LABELS["popular-challenges"],
      "Popular Challenge",
    );
    assert.equal(
      Dashboard.TYPE_LABELS["academic-challenges"],
      "Academic Challenge",
    );
  });

  test("has no label for unknown types (caller falls back to raw type)", function () {
    assert.equal(Dashboard.TYPE_LABELS.unknown, undefined);
  });
});

describe("dashboard: contentItemUrl", function () {
  test("builds edit URLs for standard content types", function () {
    assert.equal(
      Dashboard.contentItemUrl({ type: "evidence", id: 5 }),
      "evidence/edit-[id].html?id=5",
    );
    assert.equal(
      Dashboard.contentItemUrl({ type: "essays", id: 7 }),
      "essays/edit-[id].html?id=7",
    );
    assert.equal(
      Dashboard.contentItemUrl({ type: "responses", id: 3 }),
      "debate/edit-[id].html?id=3",
    );
    assert.equal(
      Dashboard.contentItemUrl({ type: "historiography", id: 9 }),
      "historiography/edit-[id].html?id=9",
    );
    assert.equal(
      Dashboard.contentItemUrl({ type: "blog-posts", id: 2 }),
      "blog/edit-[id].html?id=2",
    );
    assert.equal(
      Dashboard.contentItemUrl({ type: "popular-challenges", id: 4 }),
      "debate/popular-challenges/edit-[id].html?id=4",
    );
    assert.equal(
      Dashboard.contentItemUrl({ type: "academic-challenges", id: 6 }),
      "debate/academic-challenges/edit-[id].html?id=6",
    );
  });

  test("collections always link to the collections index", function () {
    assert.equal(
      Dashboard.contentItemUrl({ type: "collections", id: 1 }),
      "collections/index.html",
    );
  });

  test("resources link to their list_key page", function () {
    assert.equal(
      Dashboard.contentItemUrl({ type: "resources", list_key: "parables" }),
      "resources/parables.html",
    );
  });

  test("resources with a missing list_key fall back to an empty slug", function () {
    assert.equal(
      Dashboard.contentItemUrl({ type: "resources" }),
      "resources/.html",
    );
  });

  test("unknown types return a harmless placeholder link", function () {
    assert.equal(Dashboard.contentItemUrl({ type: "mystery", id: 1 }), "#");
  });
});

describe("dashboard: sections", function () {
  const items = [
    { id: 1, published_draft: 1, updated_at: "2026-03-02" },
    { id: 2, published_draft: 0, updated_at: "2026-03-01" },
    { id: 3, published_draft: 0, updated_at: null },
  ];
  const shape = (sections) => Array.from(sections, (s) => [s.title, Array.from(s.items, (i) => i.id)]);

  test("shows recent changes, then everything with drafts first", function () {
    assert.deepEqual(shape(Dashboard.dashboardSections(items, false)), [
      ["Recent changes", [1, 2]],
      ["All content, drafts first", [2, 3, 1]],
    ]);
  });

  test("a filtered list is one table with drafts first", function () {
    assert.deepEqual(shape(Dashboard.dashboardSections(items, true)), [[null, [2, 3, 1]]]);
  });
});

describe("dashboard: search box", function () {
  test("the browser does not check the spelling of a search", async function () {
    const created = [];
    let onReady;
    const element = () => ({
      className: "",
      style: {},
      setAttribute() {},
      appendChild() {},
      addEventListener() {},
      querySelector: () => null,
    });
    vm.runInNewContext(dashboardSource, {
      window: {},
      document: {
        addEventListener: (_type, handler) => { onReady = handler; },
        getElementById: element,
        querySelector: element,
        createElement: () => {
          const el = element();
          created.push(el);
          return el;
        },
      },
      AdminLayout: { injectSidebar() {} },
      AdminAuth: { requireSession: async () => true },
      Admin: { api: { get: async () => [{ id: 1, type: "essays", title: "A" }] }, statusBadge: element, formatDate: () => "" },
      console: { error() {}, warn() {} },
    });
    await onReady();
    assert.equal(created.find((el) => el.id === "filter-search").spellcheck, false);
  });
});

describe("dashboard: load error", function () {
  test("an error message with markup shows as text, not as HTML", async function () {
    let onReady;
    const main = { tag: "main", innerHTML: "", children: [], appendChild(child) { this.children.push(child); } };
    const element = (tag) => ({
      tag,
      children: [],
      style: {},
      setAttribute() {},
      appendChild(child) { this.children.push(child); },
      addEventListener() {},
    });
    const message = '<img src=x onerror="alert(1)">';
    vm.runInNewContext(dashboardSource, {
      window: {},
      document: {
        addEventListener: (_type, handler) => { onReady = handler; },
        getElementById: (id) => (id === "dashboard-content" ? main : element()),
        querySelector: element,
        createElement: (tag) => element(tag),
      },
      AdminLayout: { injectSidebar() {} },
      AdminAuth: { requireSession: async () => true },
      Admin: { api: { get: async () => { throw new Error(message); } } },
      console: { error() {}, warn() {} },
    });
    await onReady();
    assert.equal(main.innerHTML, "");
    assert.equal(main.children.length, 1);
    const [errorEl] = main.children;
    assert.equal(errorEl.className, "admin-error");
    assert.equal(errorEl.textContent, message);
  });
});

describe("dashboard: table", function () {
  test("starts each row with the record's ID", async function () {
    let onReady;
    const element = (tag) => ({
      tag,
      children: [],
      style: {},
      setAttribute() {},
      appendChild(child) { this.children.push(child); },
      addEventListener() {},
    });
    const created = [];
    vm.runInNewContext(dashboardSource, {
      window: {},
      document: {
        addEventListener: (_type, handler) => { onReady = handler; },
        getElementById: element,
        querySelector: element,
        createElement: (tag) => {
          const el = element(tag);
          created.push(el);
          return el;
        },
      },
      AdminLayout: { injectSidebar() {} },
      AdminAuth: { requireSession: async () => true },
      Admin: {
        api: { get: async () => [{ id: 861, type: "evidence", title: "A", published_draft: 0 }] },
        typeBadge: element,
        statusBadge: element,
        formatDate: () => "",
      },
      console: { error() {}, warn() {} },
    });
    await onReady();
    const [head, row] = created.filter((el) => el.tag === "tr");
    assert.equal(head.children[0].textContent, "ID");
    assert.equal(row.children[0].textContent, 861);
  });
});
