// Smoke tests for utils/templates.js — node:test + node:assert.
// Loads the real ES module with dynamic import() (TEST-9). renderCard puts
// a caller-supplied URL in an href, so the blocked-scheme path is tested (TEST-7).

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");

const MODULE = "../templates.js";

describe("renderCard", () => {
  test("module imports and exports renderCard", async () => {
    const mod = await import(MODULE);
    assert.equal(typeof mod.renderCard, "function");
  });

  test("a relative url makes the card a link", async () => {
    const { renderCard } = await import(MODULE);
    const out = String(renderCard({ title: "A", url: "/contextual-essays/a" }));
    assert.ok(out.startsWith('<a href="/contextual-essays/a" class="card">'), out);
  });

  test("a javascript: url gives a card without a link", async () => {
    const { renderCard } = await import(MODULE);
    const out = String(renderCard({ title: "A", url: "javascript:alert(1)" }));
    assert.ok(out.startsWith('<div class="card">'), out);
    assert.ok(!out.includes("href="), out);
  });

  test("a thumbnail renders the standard list image", async () => {
    const { renderCard } = await import(MODULE);
    const out = String(
      renderCard({
        title: "A",
        url: "/contextual-essays/a",
        thumbnail: "/uploads/2026/01/a-thumb.jpg",
      }),
    );
    assert.ok(
      out.includes(
        '<img class="card-thumbnail" src="/uploads/2026/01/a-thumb.jpg" alt="" loading="lazy" width="80" height="80" />',
      ),
      out,
    );
  });

  test("a null thumbnail renders the placeholder box, an absent one none", async () => {
    const { renderCard } = await import(MODULE);
    const unset = String(renderCard({ title: "A", thumbnail: null }));
    assert.ok(
      unset.includes(
        '<div class="card-thumbnail card-thumbnail--empty" aria-hidden="true"></div>',
      ),
      unset,
    );
    const absent = String(renderCard({ title: "A" }));
    assert.ok(!absent.includes("card-thumbnail"), absent);
  });

  test("an unsafe thumbnail source renders the placeholder, never the source", async () => {
    const { renderCard } = await import(MODULE);
    const out = String(
      renderCard({ title: "A", thumbnail: "javascript:alert(1)" }),
    );
    assert.ok(!out.includes("javascript:"), out);
    assert.ok(out.includes("card-thumbnail--empty"), out);
  });
});

describe("renderSnippet", () => {
  test("keeps the match marks and escapes the stored text", async () => {
    const { renderSnippet } = await import(MODULE);
    assert.equal(
      String(renderSnippet('<mark>A</mark> <img src=x onerror=alert(1)> <mark class="x">')),
      '<mark>A</mark> &lt;img src=x onerror=alert(1)&gt; &lt;mark class=&quot;x&quot;&gt;',
    );
  });
});
