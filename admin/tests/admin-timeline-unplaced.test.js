// AdminTimelineUnplaced tests — node:test + node:assert.
// Runs the real timeline-unplaced.js against a small fake DOM (TEST-8).

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const { runClassicScript } = require("./helpers/load-bridge");

function makeElement() {
  return {
    children: [],
    hidden: true,
    value: "",
    textContent: "",
    addEventListener() {},
    setAttribute() {},
    appendChild(child) { this.children.push(child); },
    replaceChildren(...children) { this.children = children; },
  };
}

function createEnv(get) {
  const elements = {};
  const toasts = [];
  const win = { showToast: (message, type) => toasts.push({ message, type }) };
  runClassicScript("admin-timeline/timeline-unplaced.js", win, {
    Admin: { api: { get } },
    document: {
      getElementById: (id) => (elements[id] ||= makeElement()),
      createElement: makeElement,
    },
    console: { error() {}, warn() {} },
  });
  return { Unplaced: win.AdminTimelineUnplaced, el: (id) => elements[id], toasts };
}

const records = (n) =>
  Array.from({ length: n }, (_, i) => ({
    id: i + 1,
    title: `Invented record ${i + 1}`,
    gospel_category: i % 2 ? "people" : "events",
  }));

describe("AdminTimelineUnplaced", () => {
  test("filters by title and category", () => {
    const { Unplaced } = createEnv(async () => []);
    const found = Unplaced.filterRecords(records(12), { category: "people", text: "record 1" });
    assert.deepEqual(found.map((r) => r.id), [10, 12]);
  });

  test("draws at most 50 rows and counts them all", async () => {
    const env = createEnv(async () => records(60));
    await env.Unplaced.load();
    assert.equal(env.el("timeline-unplaced-list").children.length, 50);
    assert.equal(env.el("timeline-unplaced-btn").textContent, "Unplaced (60)");
    assert.match(env.el("timeline-unplaced-status").textContent, /type to narrow/);

    env.Unplaced.remove(1);
    assert.equal(env.el("timeline-unplaced-btn").textContent, "Unplaced (59)");
    assert.equal(env.Unplaced.getById(1), undefined);
  });

  test("says so when the list does not load", async () => {
    const env = createEnv(async () => { throw new Error("offline"); });
    await env.Unplaced.load();
    assert.deepEqual(env.toasts.map((t) => t.type), ["error"]);
  });
});
