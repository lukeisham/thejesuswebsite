// Smoke tests for utils/safe-url.js — node:test + node:assert.
// Loads the real ES module with dynamic import() (TEST-9). The module guards
// every database URL that reaches an href, so the blocked schemes are the
// behaviour under test (TEST-7).

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");

const MODULE = "../safe-url.js";

describe("safeHref", () => {
  test("module imports and exports safeHref", async () => {
    const mod = await import(MODULE);
    assert.equal(typeof mod.safeHref, "function");
  });

  test("http, https and relative URLs pass unchanged", async () => {
    const { safeHref } = await import(MODULE);
    assert.equal(safeHref("https://example.org/a?b=1"), "https://example.org/a?b=1");
    assert.equal(safeHref("http://example.org"), "http://example.org");
    assert.equal(safeHref("/contextual-essays/a-b"), "/contextual-essays/a-b");
  });

  test("javascript:, data: and vbscript: URLs are blocked, also when disguised", async () => {
    const { safeHref } = await import(MODULE);
    assert.equal(safeHref("javascript:alert(1)"), "");
    assert.equal(safeHref("  JaVaScRiPt:alert(1)"), "");
    assert.equal(safeHref("java\nscript:alert(1)"), "");
    assert.equal(safeHref("data:text/html,<script>alert(1)</script>"), "");
    assert.equal(safeHref("vbscript:msgbox(1)"), "");
  });

  test("a bare host with no scheme gives an empty string", async () => {
    const { safeHref } = await import(MODULE);
    assert.equal(safeHref("example.com/x"), "");
    assert.equal(safeHref("www.example.org/a"), "");
  });

  test("relative paths and scheme URLs with a dot after the scheme pass unchanged", async () => {
    const { safeHref } = await import(MODULE);
    assert.equal(safeHref("/evidence/x"), "/evidence/x");
    assert.equal(safeHref("#top"), "#top");
    assert.equal(safeHref("?q=1"), "?q=1");
    assert.equal(safeHref("./a.html"), "./a.html");
    assert.equal(safeHref("../a"), "../a");
    assert.equal(safeHref("evidence/x.pdf"), "evidence/x.pdf");
    assert.equal(safeHref("https://example.com/x"), "https://example.com/x");
  });

  test("a non-string, an empty string and an unparsable URL give an empty string", async () => {
    const { safeHref } = await import(MODULE);
    assert.equal(safeHref(null), "");
    assert.equal(safeHref(undefined), "");
    assert.equal(safeHref(42), "");
    assert.equal(safeHref("   "), "");
    assert.equal(safeHref("http://"), "");
  });
});
