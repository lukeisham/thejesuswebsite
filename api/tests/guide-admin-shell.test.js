// Guide test for setup/ARCHITECTURE/admin-shell.md ("Cross-module behaviour", row 1).
//
// This file does not test behaviour. It reads source files as text and fails
// when an admin page uses the Admin helper without loading admin.js. Each check
// is a pure function of the page text, so the "each scan can fail" block can
// feed it a broken page.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

const REPO = path.resolve(__dirname, "..", "..");
const GUIDE = "setup/ARCHITECTURE/admin-shell.md";
const SHELL_FILE = "admin/assets/js/admin.js";

function read(relPath) {
  return fs.readFileSync(path.join(REPO, relPath), "utf8");
}

/** Every .html file below `relDir`, outside test folders, as repo-relative paths. */
function htmlFilesUnder(relDir) {
  const out = [];
  for (const entry of fs.readdirSync(path.join(REPO, relDir), { withFileTypes: true })) {
    const rel = path.posix.join(relDir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "tests" || entry.name === "node_modules") continue;
      out.push(...htmlFilesUnder(rel));
    } else if (entry.name.endsWith(".html")) {
      out.push(rel);
    }
  }
  return out;
}

/** The admin script that a page loads, as repo-relative paths. Only same-app `/admin/` and relative paths count. */
function loadedScripts(page, html) {
  return [...html.matchAll(/<script[^>]*\bsrc="([^"]+)"/g)]
    .map((m) => m[1])
    .filter((src) => !/^https?:/.test(src))
    .map((src) => (src.startsWith("/admin/") ? src.slice(1) : path.posix.join(path.posix.dirname(page), src)));
}

/** Row 1: a page that calls the Admin helper, itself or in a script it loads, also loads admin.js. */
function missingShell(page, html, readScript = read) {
  const scripts = loadedScripts(page, html).filter((f) => f.endsWith(".js"));
  const loadedOk = scripts.map((f) => path.posix.normalize(f));
  const scriptTexts = scripts.filter((f) => fs.existsSync(path.join(REPO, f))).map((f) => readScript(f));
  const usesHelper = [html, ...scriptTexts].some((t) => /\bAdmin\.[A-Za-z]/.test(t));
  return usesHelper && !loadedOk.includes(SHELL_FILE);
}

describe(`${GUIDE} cross-module behaviour: admin pages load the shell`, () => {
  const pages = htmlFilesUnder("admin");

  test("the scan finds the admin pages", () => {
    assert.ok(pages.length > 20, "Expected the admin pages.");
  });

  test("row 1: every admin page that calls Admin. loads admin.js", () => {
    const offenders = pages.filter((page) => missingShell(page, read(page)));
    assert.deepEqual(
      offenders,
      [],
      `${GUIDE} row 1: these pages use the Admin helper without loading ${SHELL_FILE}.`,
    );
  });
});

describe(`${GUIDE} each scan can fail`, () => {
  test("row 1: a page that calls Admin. and does not load admin.js is found", () => {
    const broken = '<script src="assets/js/admin-http.js"></script><script>Admin.api.get("/x");</script>';
    assert.ok(missingShell("admin/x/index.html", broken, () => ""));
  });

  test("row 1: a page that loads admin.js is not found", () => {
    const fine = '<script src="../assets/js/admin.js"></script><script>Admin.api.get("/x");</script>';
    assert.ok(!missingShell("admin/x/index.html", fine, () => ""));
  });

  test("row 1: a page with no Admin call is not found", () => {
    assert.ok(!missingShell("admin/x/index.html", "<p>plain</p>", () => ""));
  });
});
