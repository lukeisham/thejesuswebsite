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

  test("a published manuscript panel item links same-tab to its entry", async () => {
    const { buildIdentifierItem } = await import(
      `file://${path.join(__dirname, "../assets/js/evidence-detail.js")}`
    );
    const out = String(
      buildIdentifierItem({
        id: 42,
        title: "Generic title that must not win",
        manuscript_title: "Codex Sinaiticus",
        manuscript_number: "א01",
        external_url: "https://example.org/sinaiticus",
        published_draft: 1,
      }),
    );
    assert.ok(
      out.includes('href="/resources/manuscripts.html#manuscript-42"'),
      out,
    );
    assert.ok(out.includes("Codex Sinaiticus"), out);
    assert.ok(!out.includes("Generic title"), out);
    assert.ok(!out.includes('target="_blank"'), out);
    assert.ok(!out.includes("icon-external-link"), out);
  });

  test("a draft manuscript panel item is unlinked and technical-only falls back", async () => {
    const { buildIdentifierItem } = await import(
      `file://${path.join(__dirname, "../assets/js/evidence-detail.js")}`
    );
    const out = String(
      buildIdentifierItem({
        id: 43,
        title: "Generic",
        manuscript_title: null,
        manuscript_number: "P52",
        external_url: "https://example.org/p52",
        published_draft: 0,
      }),
    );
    assert.ok(out.includes("P52"), out);
    assert.ok(!out.includes("href="), out);
  });

  test("a non-manuscript panel item still links externally", async () => {
    const { buildIdentifierItem } = await import(
      `file://${path.join(__dirname, "../assets/js/evidence-detail.js")}`
    );
    const out = String(
      buildIdentifierItem({
        id: 45,
        title: "Pilate Stone",
        external_url: "https://example.org/pilate",
        published_draft: 1,
      }),
    );
    assert.ok(out.includes('href="https://example.org/pilate"'), out);
    assert.ok(out.includes('target="_blank"'), out);
    assert.ok(out.includes("icon-external-link"), out);
  });

  // The verse block holds the data-esv-ref paragraph, then its esv.org link
  // outside that element (ESV guide row 2), so two paragraphs are expected.
  test("a whitespace-only verse makes no empty element", () => {
    const markup = node("evidence-verse").innerHTML;
    assert.equal(markup.match(/<p[ >]/g).length, 2);
    assert.doesNotMatch(markup, /=""/);
    assert.match(markup, /<p data-esv-ref="John 3:16">John 3:16<\/p>/);
    assert.match(markup, /<a href="https:\/\/www\.esv\.org\/John\+3:16\/"[^>]*>John 3:16<\/a><\/p>$/);
  });
});
