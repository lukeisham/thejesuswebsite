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
    scrollIntoView() {},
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
  const calls = [];
  const main = fakeElement("main");
  let ranking;
  let adminApi;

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
          { id: 3, wikipedia_article_title: "Later", wikipedia_article_rank_number: 7, published_draft: 1 },
          { id: 1, wikipedia_article_title: "Bad", wikipedia_article_url: "javascript:alert(1)", wikipedia_article_rank_number: 1, published_draft: 0 },
          { id: 2, wikipedia_article_title: "Good", wikipedia_article_url: "https://example.org/a", wikipedia_article_rank_number: 2, published_draft: 1 },
        ],
        put: fail,
        post: fail,
      },
      statusBadge: (published) => Object.assign(fakeElement("span"), { textContent: published ? "Published" : "Draft" }),
      publishItem: async (type, id) => {
        calls.push({ method: "publish", url: `${type}/${id}` });
        return { published_draft: 1 };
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
    adminApi = Admin.api;
    await onReady();
  });

  // The number slot of each row that the last render drew, in list order.
  const slots = () =>
    descendants(main)
      .filter((el) => el.className === "rank-position")
      .map((el) => el.textContent ?? el.children[0].textContent);

  test("numbers count published articles only and a draft shows its mark", () => {
    assert.deepEqual(slots(), ["Draft", 1, 2]);
  });

  test("a reorder stores ranks 1..N, drafts included, and Add goes to the end", async () => {
    const sent = [];
    const { put, post } = adminApi;
    adminApi.put = async (url, body) => { sent.push([url, body.wikipedia_article_rank_number]); };
    adminApi.post = async (_url, body) => { sent.push(["post", body.wikipedia_article_rank_number]); return { id: 4, ...body }; };

    await ranking.save([]);
    const byId = (id) => created.filter((el) => el.id === id).at(-1);
    byId("inline-title").value = "New";
    byId("inline-slug").value = "new";
    await created.filter((el) => el.textContent === "Save as Draft").at(-1).listeners.click();
    Object.assign(adminApi, { put, post });

    assert.deepEqual(sent, [["/wikipedia/1", 1], ["/wikipedia/2", 2], ["/wikipedia/3", 3], ["post", 4]]);
    assert.deepEqual(slots(), ["Draft", 1, 2, "Draft"]);
  });

  test("only an http(s) article URL becomes a link", () => {
    const links = descendants(main).filter((el) => el.tag === "a");
    assert.deepEqual(links.map((a) => a.href), ["https://example.org/a"]);
  });

  test("a failed ranking save shows an error toast and rejects", async () => {
    await assert.rejects(ranking.save([]), /server down/);
    assert.deepEqual(toasts, [{ message: "Failed to save order: server down", type: "error" }]);
  });

  test("the browser checks the spelling of the article title only", () => {
    const byId = (id) => created.find((el) => el.id === id);
    assert.equal(byId("inline-title").spellcheck, true);
    for (const id of ["inline-url", "inline-date", "inline-slug", "bulk-wiki-textarea"]) {
      assert.equal(byId(id).spellcheck, false, id);
    }
  });

  test("the inline form wires its slug once, from the title to the slug", () => {
    assert.equal(autoSlugWiring.length, 1);
    const [titleInput, slugInput] = autoSlugWiring[0];
    assert.equal(titleInput.id, "inline-title");
    assert.equal(slugInput.id, "inline-slug");
  });

  test("a failed bulk upload line is logged and counted", async () => {
    const textarea = created.find((el) => el.id === "bulk-wiki-textarea");
    const upload = created.find((el) => el.textContent === "Upload as Draft");
    textarea.value = "Title, https://example.org/b, 3";

    await upload.listeners.click();

    assert.deepEqual(warnings, ["Bulk upload: line 1 failed:"]);
    assert.ok(created.some((el) => el.textContent === "0 added, 1 skipped"));
  });

  test("the row button publishes through the publish route", async () => {
    await created.filter((el) => el.textContent === "Publish" && el.listeners.click)[0].listeners.click({ stopPropagation() {} });
    assert.deepEqual(calls, [{ method: "publish", url: "wikipedia/1" }]);
  });

  test("editing a row saves its three fields and no state", async () => {
    const sent = [];
    adminApi.put = async (url, body) => { sent.push({ url, body }); return body; };
    created.filter((el) => el.textContent === "Edit").at(-1).listeners.click({ stopPropagation() {} });
    await created.filter((el) => el.textContent === "Save Changes").at(-1).listeners.click();
    assert.equal(sent[0].url, "/wikipedia/4");
    assert.deepEqual(Object.keys(sent[0].body), [
      "wikipedia_article_title",
      "wikipedia_article_url",
      "wikipedia_article_latest_revision_date",
    ]);
  });
});
