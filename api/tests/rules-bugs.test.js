// Bug check (TEST-11, mark `bug`): one code-reading check for each rule.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const { read, tracked, source, stripComments, matches, assertOnlyListed } = require("./helpers/rule-scan");

// Third-party library code under admin/assets/vendor/ is copied byte-for-byte and
// never edited (VEN-1), so the house bug rules do not scan it.
const VENDORED = /^admin\/assets\/vendor\//;

const KNOWN_EMPTY_CATCH = {};
const KNOWN_INLINE_ERRORS = {
  "api/routes/auth.js": [1, "issue 513"],
  "api/routes/dev-bypass.js": [5, "issue 513"],
  "api/server.js": [2, "issue 513"],
};
// The reduced-motion override (D-021).
const IMPORTANT_ALLOWED = {
  "frontend/assets/css/base/animations.css": [2, "D-021"],
};

const SECRET = /sk-[A-Za-z0-9_-]{20,}|ghp_[A-Za-z0-9]{30,}|AKIA[0-9A-Z]{16}|-----BEGIN [A-Z ]*PRIVATE KEY|(?:api_?key|secret|token|password)["']?\s*[:=]\s*["'][A-Za-z0-9_\-+/]{24,}["']/gi;
const TEXT_FILES = [".js", ".mjs", ".py", ".sh", ".yml", ".json", ".conf", ".html", ".md", ".sql", ".example"];

const emptyCatches = (file, text) => matches(file, text, /\bcatch\s*(?:\([^)]*\))?\s*\{\s*\}/g);
const secrets = (file, text) => matches(file, text, SECRET).map((hit) => ({ ...hit, text: "(value not shown)" }));
const inlineErrors = (file, text) =>
  matches(file, stripComments(text), /res\s*\.status\(\s*[45]\d\d\s*\)\s*\.(?:json|send)\(/g);
const osPath = (file, text) => matches(file, text, /^[^#\n]*\bos\.path\./gm);
const silentExcepts = (file, text) =>
  matches(file, text, /^[ \t]*except[ \t]*:|^[ \t]*except[ \t]+(?:Base)?Exception[^:\n]*:\s*pass\b/gm);
const importants = (file, text) => matches(file, stripComments(text), /!important/g);

const scan = (files, check) => files.flatMap((file) => check(file, read(file)));

describe("rules: bug", () => {
  test("AG-4: no empty catch", () => {
    const files = source(".js", ".mjs", ".html").filter((f) => !VENDORED.test(f));
    assert.ok(files.length > 100, "The scan found too few files.");
    assertOnlyListed("AG-4", scan(files, emptyCatches), KNOWN_EMPTY_CATCH);
  });

  test("SR-5: no secret in a tracked file", () => {
    const files = tracked(...TEXT_FILES).filter((f) => !/(^|\/)tests?\//.test(f));
    assert.ok(files.length > 300, "The scan found too few files.");
    assertOnlyListed("SR-5", scan(files, secrets));
  });

  test("API-3: error replies come from the registry", () => {
    const files = source(".js").filter((f) => f.startsWith("api/") && f !== "api/lib/error-codes.js");
    assert.ok(files.length > 50, "The scan found too few files.");
    assertOnlyListed("API-3", scan(files, inlineErrors), KNOWN_INLINE_ERRORS);
  });

  test("PY-5 and PY-6: no os.path, and no bare or silent except", () => {
    const files = source(".py");
    assert.ok(files.length > 10, "The scan found too few Python files.");
    assertOnlyListed("PY-5", scan(files, osPath));
    assertOnlyListed("PY-6", scan(files, silentExcepts));
  });

  test("CSS-5: no !important", () => {
    const files = source(".css").filter((f) => !VENDORED.test(f));
    assert.ok(files.length > 50, "The scan found too few stylesheets.");
    assertOnlyListed("CSS-5", scan(files, importants), IMPORTANT_ALLOWED);
  });
});

describe("rules: bug checks can fail", () => {
  test("each scan reports its pattern", () => {
    assert.equal(emptyCatches("a.js", "try { x(); } catch (e) {}").length, 1);
    assert.equal(secrets("a.js", `const token = "${"a1".repeat(16)}";`).length, 1);
    assert.equal(inlineErrors("a.js", 'res.status(500).json({ error: "x" });').length, 1);
    assert.equal(osPath("a.py", "p = os.path.join(a, b)").length, 1);
    assert.equal(silentExcepts("a.py", "try:\n    x()\nexcept Exception:\n    pass\n").length, 1);
    assert.equal(importants("a.css", ".a { color: var(--x) !important; }").length, 1);
  });

  test("a rule named in a comment is not a break", () => {
    assert.equal(importants("a.css", "/* never use !important */").length, 0);
  });
});
