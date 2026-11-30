// Guide test for setup/ARCHITECTURE/admin-api-client.md ("Cross-module behaviour", row 1).
//
// This file does not test behaviour. It reads source files as text and fails
// when code breaks a rule that the guide states. Each check is a pure function
// of the file text, so the "each scan can fail" block can feed it a broken copy.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

const REPO = path.resolve(__dirname, "..", "..");
const GUIDE = "setup/ARCHITECTURE/admin-api-client.md";
const ADMIN_DIR = "admin";
const CLIENT_FILE = "admin/assets/js/admin-http.js";

function read(relPath) {
  return fs.readFileSync(path.join(REPO, relPath), "utf8");
}

/** Every admin .js or .html file, outside test folders, as repo-relative paths. */
function adminFilesUnder(relDir) {
  const out = [];
  for (const entry of fs.readdirSync(path.join(REPO, relDir), { withFileTypes: true })) {
    const rel = path.posix.join(relDir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "tests" || entry.name === "node_modules") continue;
      out.push(...adminFilesUnder(rel));
    } else if (/\.(js|html)$/.test(entry.name)) {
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

/** Row 1: a file that is not the client does not call fetch(). */
function callsRawFetch(text) {
  return /\bfetch\s*\(/.test(codeOnly(text));
}

describe(`${GUIDE} cross-module behaviour: only the client calls fetch`, () => {
  const files = adminFilesUnder(ADMIN_DIR).filter((f) => f !== CLIENT_FILE);

  test("the scan finds the admin scripts", () => {
    assert.ok(files.length > 20, "Expected the admin scripts and pages.");
  });

  test("row 1: no admin file outside admin-http.js calls fetch()", () => {
    const offenders = files.filter((f) => callsRawFetch(read(f)));
    assert.deepEqual(
      offenders,
      [],
      `${GUIDE} row 1: these admin files call fetch() directly. Route the call through AdminHttp in ${CLIENT_FILE}.`,
    );
  });
});

describe(`${GUIDE} each scan can fail`, () => {
  test("row 1: a raw fetch() in a script is found; a commented one is not", () => {
    assert.ok(callsRawFetch("async function go() { return fetch('/api/x'); }"));
    assert.ok(!callsRawFetch("// fetch('/api/x') is not used here\nconst s = 'fetch(';"));
  });
});
