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

  test("the record line shows the number and links the PURL, and hides without one", async () => {
    const { renderRecordNumber } = await import(
      `file://${path.join(__dirname, "../assets/js/evidence-detail.js")}`
    );
    const purl = "https://example.test/id/evidence/862";
    renderRecordNumber({ id: 862, purl });
    assert.equal(node("evidence-record").hidden, false);
    assert.equal(node("evidence-record").innerHTML, `Record number: 862, PURL: <a href="${purl}">${purl}</a>`);

    renderRecordNumber({ id: 862 });
    assert.equal(node("evidence-record").hidden, true);
  });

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

  // A verse appears once, as an esv.org link (ESV guide row 2). The tooltip
  // adds the passage text on hover, so the page writes no old verse element
  // and the page test sees one paragraph and one link.
  test("a whitespace-only verse makes no empty element", () => {
    const markup = node("evidence-verse").innerHTML;
    assert.equal(markup.match(/<p[ >]/g).length, 1);
    assert.equal(markup.match(/<a /g).length, 1);
    assert.doesNotMatch(markup, /=""/);
    const retiredAttribute = ["data", "esv", "ref"].join("-");
    assert.ok(!markup.includes(retiredAttribute));
    assert.match(markup, /<p><a href="https:\/\/www\.esv\.org\/John\+3:16\/"[^>]*>John 3:16<\/a><\/p>$/);
  });

  test("the primary picture keeps alt, caption and credit separate, eager with srcset", async () => {
    const { renderPictures } = await import(
      `file://${path.join(__dirname, "../assets/js/evidence-detail.js")}`
    );
    const savedElement = globalThis.Element;
    globalThis.Element = class {};
    try {
      renderPictures(
        {
          version: 1,
          blocks: [
            { type: "paragraph", content: [{ type: "text", text: "Body text." }] },
          ],
        },
        "/uploads/stone.jpg",
        "Stone & soil",
        "A <stone>",
        {
          width: 1440,
          height: 960,
          displayPath: "/uploads/stone-display.jpg",
          slug: "sample",
        },
        "Photo: X",
      );
    } finally {
      if (savedElement === undefined) delete globalThis.Element;
      else globalThis.Element = savedElement;
    }
    const markup = node("evidence-pictures").innerHTML;
    assert.ok(markup.includes('<figure class="figure-standard">'), markup);
    assert.ok(
      markup.includes(
        'srcset="/uploads/stone-display.jpg 720w, /uploads/stone.jpg 1440w"',
      ),
      markup,
    );
    assert.ok(markup.includes('alt="Stone &amp; soil"'), markup);
    assert.ok(markup.includes('fetchpriority="high"'), markup);
    assert.ok(markup.includes("data-stored-size"), markup);
    assert.ok(markup.includes('width="1440" height="960"'), markup);
    assert.ok(
      markup.includes(
        '<figcaption><span class="figure-caption">A &lt;stone&gt;</span><span class="figure-credit">Photo: X</span></figcaption>',
      ),
      markup,
    );
  });

  test("no caption means no caption line: the alt never stands in for it", async () => {
    const { renderPictures } = await import(
      `file://${path.join(__dirname, "../assets/js/evidence-detail.js")}`
    );
    const savedElement = globalThis.Element;
    globalThis.Element = class {};
    let cleaned;
    try {
      cleaned = renderPictures(
        {
          version: 1,
          blocks: [
            { type: "paragraph", content: [{ type: "text", text: "Before." }] },
            {
              type: "figure",
              src: "/uploads/b.jpg",
              caption: "Cap",
              alt: "Alt",
              credit: "Photo: Y",
            },
            { type: "paragraph", content: [{ type: "text", text: "After." }] },
          ],
        },
        "/uploads/stone.gif",
        "Alt only",
        "",
        { width: 640, height: 480, displayPath: null, slug: "sample" },
        "",
      );
    } finally {
      if (savedElement === undefined) delete globalThis.Element;
      else globalThis.Element = savedElement;
    }
    const markup = node("evidence-pictures").innerHTML;
    // A null display copy is normal: the primary file serves alone, with
    // its stored size and no srcset.
    assert.ok(markup.includes('src="/uploads/stone.gif"'), markup);
    assert.ok(!markup.includes("srcset="), markup);
    assert.ok(markup.includes('alt="Alt only"'), markup);
    assert.ok(!markup.includes(">Alt only</span>"), markup);
    // The extracted figure carries its own alt, caption and credit, and
    // leaves the returned body.
    assert.ok(markup.includes('alt="Alt"'), markup);
    assert.ok(
      markup.includes(
        '<figcaption><span class="figure-caption">Cap</span><span class="figure-credit">Photo: Y</span></figcaption>',
      ),
      markup,
    );
    assert.ok(!cleaned.blocks.some((block) => block.type === "figure"), cleaned);
    assert.deepEqual(
      cleaned.blocks.map((block) => block.content[0].text),
      ["Before.", "After."],
    );
  });
});

// A generated page carries the record's text, marked data-prerendered by
// api/services/page-generator.js. A failed read must leave that text on
// screen: no skeleton over it, and no error state in its place.
describe("evidence-detail.js on a pre-rendered page", () => {
  const saved = {};
  const nodes = new Map();
  const events = [];

  function fakeNode(id) {
    let hidden = false;
    return {
      get hidden() { return hidden; },
      set hidden(value) { hidden = value; events.push(`${id}:${value}`); },
      innerHTML: "",
      textContent: "",
      dataset: id === "evidence-content" ? { prerendered: "" } : {},
      style: {},
      classList: { add() {}, remove() {}, contains: () => false },
      setAttribute() {},
      appendChild() {},
      append() {},
      remove() {},
      addEventListener() {},
      // The error toast builds its own nodes and appends into them.
      querySelector: () => fakeNode("child"),
      querySelectorAll: () => [],
    };
  }

  function node(id) {
    if (!nodes.has(id)) nodes.set(id, fakeNode(id));
    return nodes.get(id);
  }

  before(async () => {
    for (const name of ["document", "window", "fetch", "requestAnimationFrame"]) saved[name] = globalThis[name];
    globalThis.requestAnimationFrame = () => 0;
    let fetched;
    const readDone = new Promise((resolve) => { fetched = resolve; });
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
      head: fakeNode("head"),
      body: fakeNode("body"),
      getElementById: node,
      querySelector: () => null,
      querySelectorAll: () => [],
      createElement: () => fakeNode("new"),
      createTextNode: (text) => ({ textContent: text }),
      createElementNS: () => fakeNode("new"),
    };
    globalThis.fetch = async () => {
      fetched();
      return { ok: false, status: 500, json: async () => ({ error: { code: "E-SERVER-001" } }) };
    };
    await import(`file://${path.join(__dirname, "../assets/js/evidence-detail.js")}?prerendered`);
    await readDone;
    await new Promise((resolve) => setTimeout(resolve, 20));
  });

  after(() => Object.assign(globalThis, saved));

  test("the pre-rendered article is never hidden and the skeleton never shown", () => {
    assert.ok(!events.includes("evidence-content:true"), events.join(", "));
    assert.ok(!events.includes("skeleton-state:false"), events.join(", "));
  });

  test("a failed read shows no error state over the pre-rendered text", () => {
    assert.ok(!events.includes("error-state:false"), events.join(", "));
  });
});
