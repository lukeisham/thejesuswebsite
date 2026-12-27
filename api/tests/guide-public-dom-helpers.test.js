// Guide test for setup/ARCHITECTURE/public-dom-helpers.md ("Cross-module behaviour", row 1).
//
// This file does not test behaviour. It reads source files as text and fails
// when a second escaping function appears. Each check is a pure function of the
// file texts, so the "each scan can fail" block can feed it a broken copy.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

const REPO = path.resolve(__dirname, "..", "..");
const GUIDE = "setup/ARCHITECTURE/public-dom-helpers.md";
const OWNER = "frontend/assets/js/utils/escape-html.js";

function read(relPath) {
  return fs.readFileSync(path.join(REPO, relPath), "utf8");
}

/** Every .js file below `relDir`, outside test folders, as repo-relative paths. */
function jsFilesUnder(relDir) {
  const out = [];
  for (const entry of fs.readdirSync(path.join(REPO, relDir), { withFileTypes: true })) {
    const rel = path.posix.join(relDir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "tests" || entry.name === "node_modules") continue;
      out.push(...jsFilesUnder(rel));
    } else if (entry.name.endsWith(".js")) {
      out.push(rel);
    }
  }
  return out;
}

/** A local definition of an escaping function: `function esc(`, `const escapeHTML =` and the like. */
const LOCAL_ESCAPER = /\b(?:function\s+(?:escapeHTML|esc)\s*\(|(?:const|let|var)\s+(?:escapeHTML|esc)\s*=)/;

/** Row 1: no file other than the owner defines an escaping function. */
function localEscapers(text) {
  return LOCAL_ESCAPER.test(text);
}

describe(`${GUIDE} cross-module behaviour: one escaping function`, () => {
  const files = [...jsFilesUnder("frontend/assets/js"), ...jsFilesUnder("admin/assets/js")].filter(
    (f) => f !== OWNER,
  );

  test("the scan finds the page and admin scripts", () => {
    assert.ok(files.length > 50, "Expected the frontend and admin scripts.");
  });

  test("row 1: no other script defines escapeHTML or esc", () => {
    const offenders = files.filter((f) => localEscapers(read(f)));
    assert.deepEqual(
      offenders,
      [],
      `${GUIDE} row 1: these files define their own escaper. Import escapeHTML from ${OWNER} instead.`,
    );
  });
});

describe(`${GUIDE} each scan can fail`, () => {
  test("row 1: a local escapeHTML is found, and a call to it is not", () => {
    assert.ok(localEscapers("function escapeHTML(s) { return s; }"));
    assert.ok(localEscapers("const esc = (s) => s;"));
    assert.ok(!localEscapers("import { escapeHTML } from './escape-html.js'; escapeHTML(x);"));
  });
});
