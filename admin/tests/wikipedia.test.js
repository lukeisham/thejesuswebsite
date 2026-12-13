// Smoke test for the inline script of admin/wikipedia/index.html. It runs the
// real script text over a small fake DOM (TEST-8), with the real link check of
// admin/assets/js/admin.js.
//
// Run with: node --test admin/tests/wikipedia.test.js

const { test, describe, before } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

const PAGE = path.join(__dirname, "..", "wikipedia", "index.html");
const { isHttpUrl } = require("../assets/js/admin.js");

function fakeElement(tag) {
  return {
    tag,
    children: [],
    listeners: {},
    style: {},
    dataset: {},
    classList: { add() {} },
    value: "",
    appendChild(child) { this.children.push(child); return child; },
    removeChild() {},
    remove() {},
    setAttribute() {},
    addEventListener(type, listener) { this.listeners[type] = listener; },
    querySelectorAll() { return this.children; },
    set innerHTML(value) { this.children = []; },
  };
}

function descendants(el) {
  return el.children.flatMap((child) => [child, ...descendants(child)]);
}

describe("admin Wikipedia page script", () => {
  const created = [];
  const warnings = [];
  const toasts = [];
  const autoSlugWiring = [];
  const main = fakeElement("main");
  let ranking;

  before(async () => {
    const html = fs.readFileSync(PAGE, "utf8");
    const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
    let onReady;
    const document = {
      addEventListener: (_type, listener) => { onReady = listener; },
      getElementById: (id) => (id === "wikipedia-content" ? main : fakeElement("div")),
      createElement: (tag) => { const el = fakeElement(tag); created.push(el); return el; },
      createTextNode: () => fakeElement("#text"),
      querySelector: () => fakeElement("div"),
    };
    const AdminLayout = { injectSidebar() {}, injectTopbar() {} };
    const AdminEditorUtils = { wireAutoSlug: (titleInput, slugInput) => autoSlugWiring.push([titleInput, slugInput]) };
    const fail = async () => { throw new Error("server down"); };
    const Admin = {
      api: {
        get: async () => [
          { id: 1, wikipedia_article_title: "Bad", wikipedia_article_url: "javascript:alert(1)" },
          { id: 2, wikipedia_article_title: "Good", wikipedia_article_url: "https://example.org/a" },
        ],
        put: fail,
        post: fail,
      },
      formatDate: () => "",
      formatNumber: String,
      slugify: String,
      isHttpUrl,
    };

    new Function("document", "window", "console", "Admin", "AdminAuth", "AdminRanking", "AdminLayout", "AdminEditorUtils", script)(
      document,
      { showToast: (message, type) => toasts.push({ message, type }) },
      { warn: (message) => warnings.push(message) },
      Admin,
      { requireSession: async () => true },
      { init: (_selector, options) => { ranking = options; } },
      AdminLayout,
      AdminEditorUtils,
    );
    await onReady();
  });

  test("only an http(s) article URL becomes a link", () => {
    const links = descendants(main).filter((el) => el.tag === "a");
    assert.deepEqual(links.map((a) => a.href), ["https://example.org/a"]);
  });

  test("a failed ranking save shows an error toast and rejects", async () => {
    await assert.rejects(ranking.save([]), /server down/);
    assert.deepEqual(toasts, [{ message: "Failed to save order: server down", type: "error" }]);
  });

  test("the inline form wires its slug once, from the title to the slug", () => {
    assert.equal(autoSlugWiring.length, 1);
    const [titleInput, slugInput] = autoSlugWiring[0];
    assert.equal(titleInput.id, "inline-title");
    assert.equal(slugInput.id, "inline-slug");
  });

  test("a failed bulk upload line is logged and counted", async () => {
    const textarea = created.find((el) => el.id === "bulk-wiki-textarea");
    const upload = created.find((el) => el.textContent === "Upload");
    textarea.value = "Title, https://example.org/b, 3";

    await upload.listeners.click();

    assert.deepEqual(warnings, ["Bulk upload: line 1 failed:"]);
    assert.ok(created.some((el) => el.textContent === "0 added, 1 skipped"));
  });
});
