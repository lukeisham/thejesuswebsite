// admin/assets/js/performance.js against a small fake DOM (TEST-8).

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");

function node() {
  return {
    children: [],
    ownText: "",
    set textContent(value) { this.ownText = value; this.children = []; },
    get textContent() { return this.ownText + this.children.map((c) => c.textContent).join(" "); },
    appendChild(child) { this.children.push(child); },
    setAttribute() {},
  };
}
globalThis.document = { createElement: node };

const AdminPerformance = require("../assets/js/performance.js");

async function render(report) {
  globalThis.Admin = { api: { get: async () => report } };
  const container = node();
  await AdminPerformance.render(container);
  return container.textContent;
}

describe("AdminPerformance.render", () => {
  test("draws each value with its limit and verdict", async () => {
    const text = await render({
      days: 30,
      metrics: [{ key: "lcp", label: "LCP", value: 3000, limit: 2500, samples: 4, pass: false }],
      pages: [{ page: "/a", loads: 4, lcp: { value: 3000, pass: false } }],
    });
    assert.match(text, /3\.00 s/);
    assert.match(text, /Fail · limit 2\.50 s · 4 samples/);
    assert.match(text, /\/a 4 3\.00 s \(fail\)/);
  });

  test("says so when there is no measurement", async () => {
    assert.match(await render({ days: 30, metrics: [], pages: [] }), /No speed measurements/);
  });
});
