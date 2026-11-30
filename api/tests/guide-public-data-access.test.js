// Guide test for setup/ARCHITECTURE/public-data-access.md ("Cross-module behaviour", rows 1 and 2).
//
// This file does not test behaviour. It reads source files as text. The known
// exception list (BASELINE) only gets shorter: an entry that is fixed fails the test.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

const REPO = path.resolve(__dirname, "..", "..");
const GUIDE = "setup/ARCHITECTURE/public-data-access.md";
const CLIENT = "frontend/assets/js/api.js";
// Known break (JS-5): about.js fetches its dates file directly. Log it in the issue list before it is fixed.
const BASELINE = ["frontend/assets/js/about.js"];

function read(relPath) {
  return fs.readFileSync(path.join(REPO, relPath), "utf8");
}

/** Every frontend .js file outside test folders, as repo-relative paths. */
function frontendJs(relDir) {
  const out = [];
  for (const entry of fs.readdirSync(path.join(REPO, relDir), { withFileTypes: true })) {
    const rel = path.posix.join(relDir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "tests" || entry.name === "node_modules") continue;
      out.push(...frontendJs(rel));
    } else if (entry.name.endsWith(".js")) {
      out.push(rel);
    }
  }
  return out;
}

/** Replace comments and string contents with spaces, so only code is searched. */
function codeOnly(text) {
  const blank = (m) => m.replace(/[^\n]/g, " ");
  return text
    .replace(/\/\*[\s\S]*?\*\//g, blank)
    .replace(/(^|[^:])\/\/[^\n]*/g, (m, pre) => pre + m.slice(pre.length).replace(/[^\n]/g, " "))
    .replace(/"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|`(?:[^`\\]|\\.)*`/g, blank);
}

const callsFetch = (text) => /\bfetch\s*\(/.test(codeOnly(text));
const throws = (text) => /\bthrow\b/.test(codeOnly(text));

describe(`${GUIDE} cross-module behaviour: data calls go through api.js`, () => {
  test("row 1: only api.js, and the known exceptions, call fetch()", () => {
    const callers = frontendJs("frontend/assets/js")
      .filter((f) => f !== CLIENT)
      .filter((f) => callsFetch(read(f)));
    assert.deepEqual(
      callers.sort(),
      [...BASELINE].sort(),
      `${GUIDE} row 1: the set of files that call fetch() outside ${CLIENT} differs from the known list. A new caller must go through ${CLIENT}; a fixed one must leave the list.`,
    );
  });

  test("row 2: api.js never throws", () => {
    assert.ok(!throws(read(CLIENT)), `${GUIDE} row 2: ${CLIENT} throws. Its helpers return { data, error }.`);
  });
});

describe(`${GUIDE} each scan can fail`, () => {
  test("row 1: a new fetch caller would differ from the known list", () => {
    assert.ok(callsFetch("export async function x() { return fetch('/a'); }"));
    assert.ok(!callsFetch("// fetch('/a') is only a comment\nexport const x = 1;"));
  });

  test("row 2: a throw in api.js is found; a word in a comment is not", () => {
    assert.ok(throws("export function f() { throw new Error('x'); }"));
    assert.ok(!throws("// Helpers return an ApiResult and never throw.\nexport const x = 1;"));
  });
});
