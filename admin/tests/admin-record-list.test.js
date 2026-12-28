// Run with: node --test admin/tests/admin-record-list.test.js
// Runs admin-list-kinds.js and admin-record-list.js against a small fake DOM.

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const source = (name) => fs.readFileSync(path.join(__dirname, "..", "assets", "js", name), "utf8");

function makeElement(tag) {
  return {
    tag,
    value: "",
    children: [],
    append(...added) { this.children.push(...added); },
    replaceChildren(...added) { this.children = added; },
    remove() { this.removed = true; },
  };
}

const all = (node) => [node, ...(node.children ?? []).filter((c) => typeof c === "object").flatMap(all)];

async function open(key, responses) {
  const calls = [];
  const main = makeElement("main");
  const shell = { querySelector: () => main };
  let start;
  const answer = async (url) => {
    calls.push(url);
    const value = responses[url];
    if (value instanceof Error) throw value;
    return value ?? [];
  };
  const sandbox = {
    window: {},
    console: { warn() {} },
    setTimeout,
    clearTimeout,
    confirm: () => true,
    document: {
      body: { dataset: { list: key } },
      createElement: makeElement,
      querySelector: () => shell,
      addEventListener: (type, handler) => { start = handler; },
    },
    Admin: {
      api: { get: answer, del: async (url) => calls.push(`DELETE ${url}`) },
      statusBadge: () => makeElement("span"),
      typeBadge: () => makeElement("span"),
      formatDate: (value) => value,
      publishItem: async (type, id) => calls.push(`publish ${type}/${id}`),
      unpublishItem: async (type, id) => calls.push(`unpublish ${type}/${id}`),
    },
    AdminAuth: { requireSession: async () => true },
    AdminLayout: { injectSidebar() {}, injectTopbar() {} },
  };
  vm.createContext(sandbox);
  vm.runInContext(source("admin-list-kinds.js"), sandbox);
  vm.runInContext(source("admin-record-list.js"), sandbox);
  await start();
  const nodes = () => all(main);
  return {
    calls,
    nodes,
    titles: () => nodes().filter((n) => n.tag === "a" && n.textContent !== "Edit").map((n) => n.textContent),
    control: (id) => nodes().find((n) => n.id === id),
    button: (text) => nodes().find((n) => n.tag === "button" && n.textContent === text),
  };
}

const CHALLENGES = [
  { id: 2, challenge_title: "Second", challenge_rank_number: 2, published_draft: 1 },
  { id: 1, challenge_title: "First", challenge_rank_number: 1, published_draft: 0 },
];

test("lists the records of its page in the order of its kind", async () => {
  const page = await open("academic-challenges", { "/academic-challenges/admin": CHALLENGES });
  assert.deepEqual(page.titles(), ["First", "Second"]);
});

test("filters by status", async () => {
  const page = await open("popular-challenges", { "/popular-challenges/admin": CHALLENGES });
  const status = page.control("list-status");
  status.value = "1";
  status.onchange();
  assert.deepEqual(page.titles(), ["Second"]);
});

test("search keeps the hits of this list only", async () => {
  const page = await open("popular-challenges", {
    "/popular-challenges/admin": CHALLENGES,
    "/content?search=sec&mode=fuzzy": [{ type: "popular-challenges", id: 2 }, { type: "essays", id: 1 }],
  });
  const search = page.control("list-search");
  search.value = "sec";
  search.oninput();
  await new Promise((resolve) => setTimeout(resolve, 250));
  assert.deepEqual(page.titles(), ["Second"]);
});

test("Publish calls the publish route and reloads the list", async () => {
  const page = await open("popular-challenges", { "/popular-challenges/admin": CHALLENGES });
  await page.button("Publish").onclick();
  assert.ok(page.calls.includes("publish popular-challenges/1"));
  assert.equal(page.calls.filter((c) => c === "/popular-challenges/admin").length, 2);
});

test("shows why the list did not load", async () => {
  const page = await open("essays", { "/essays/admin": new Error("500") });
  const error = page.nodes().find((n) => n.className === "admin-error");
  assert.equal(error.textContent, "Failed to load essays: 500");
});

test("every list page names a kind that exists", () => {
  const sandbox = { module: { exports: {} } };
  vm.runInNewContext(source("admin-list-kinds.js"), sandbox);
  const admin = path.join(__dirname, "..");
  const named = fs.readdirSync(admin, { recursive: true })
    .filter((file) => file.endsWith("index.html"))
    .map((file) => fs.readFileSync(path.join(admin, file), "utf8").match(/data-list="([^"]+)"/)?.[1])
    .filter(Boolean);
  assert.deepEqual(named.sort(), Object.keys(sandbox.module.exports.LIST_KINDS).sort());
});
