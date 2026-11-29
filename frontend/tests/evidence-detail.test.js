// evidence-detail.js smoke test. The module reads the DOM at import time, so it
// runs over a small fake DOM (TEST-8) with a stubbed fetch.
//
// Run with: node --test frontend/tests/evidence-detail.test.js

const { test, describe, before, after } = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");

describe("evidence-detail.js verse block", () => {
  const saved = {};
  const nodes = new Map();

  function fakeNode() {
    return {
      hidden: false,
      innerHTML: "",
      textContent: "",
      content: "",
      dataset: {},
      setAttribute() {},
      appendChild() {},
      remove() {},
      querySelector: () => null,
      querySelectorAll: () => [],
    };
  }

  function node(id) {
    if (!nodes.has(id)) nodes.set(id, fakeNode());
    return nodes.get(id);
  }

  before(async () => {
    for (const name of ["document", "window", "fetch"]) saved[name] = globalThis[name];

    let shown;
    const contentShown = new Promise((resolve) => { shown = resolve; });
    Object.defineProperty(node("evidence-content"), "hidden", {
      set(value) { if (value === false) shown(); },
    });

    globalThis.window = {
      location: {
        pathname: "/evidence/sample",
        href: "https://example.test/evidence/sample",
        origin: "https://example.test",
      },
    };
    globalThis.document = {
      readyState: "complete",
      title: "",
      head: fakeNode(),
      getElementById: node,
      querySelector: () => null,
      querySelectorAll: () => [],
      createElement: fakeNode,
    };
    globalThis.fetch = async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        slug: "sample",
        title: "Sample",
        primary_verse: "   ",
        secondary_verse: "john 3:16",
      }),
    });

    await import(`file://${path.join(__dirname, "../assets/js/evidence-detail.js")}`);
    await contentShown;
  });

  after(() => Object.assign(globalThis, saved));

  test("a whitespace-only verse makes no empty element", () => {
    const markup = node("evidence-verse").innerHTML;
    assert.equal(markup.match(/<p /g).length, 1);
    assert.doesNotMatch(markup, /=""/);
    assert.match(markup, /="John 3:16">John 3:16<\/p>$/);
  });
});
