// Guide test for setup/ARCHITECTURE/admin-components.md ("Cross-module behaviour", row 1).
//
// This file does not test behaviour. It reads source files as text and fails
// when an admin page calls showToast without loading the toast bridge. Each
// check is a pure function of the page text, so the "each scan can fail" block
// can feed it a broken page.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

const REPO = path.resolve(__dirname, "..", "..");
const GUIDE = "setup/ARCHITECTURE/admin-components.md";
const BRIDGE_FILE = "admin/assets/js/admin-toasts.js";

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

/** The scripts that a page loads, as repo-relative paths. Only same-app `/admin/` and relative paths count. */
function loadedScripts(page, html) {
  return [...html.matchAll(/<script[^>]*\bsrc="([^"]+)"/g)]
    .map((m) => m[1])
    .filter((src) => !/^https?:/.test(src))
    .map((src) => (src.startsWith("/admin/") ? src.slice(1) : path.posix.join(path.posix.dirname(page), src)))
    .map((f) => path.posix.normalize(f));
}

/** Row 1: a page that calls showToast, itself or in a script it loads, also loads the toast bridge. */
function missingBridge(page, html, readScript = read) {
  const scripts = loadedScripts(page, html).filter((f) => f.endsWith(".js"));
  const scriptTexts = scripts.filter((f) => fs.existsSync(path.join(REPO, f))).map((f) => readScript(f));
  const callsToast = [html, ...scriptTexts].some((t) => /\bshowToast\s*\(/.test(t));
  return callsToast && !scripts.includes(BRIDGE_FILE);
}

describe(`${GUIDE} cross-module behaviour: admin pages load the toast bridge`, () => {
  const pages = htmlFilesUnder("admin");

  test("the scan finds the admin pages", () => {
    assert.ok(pages.length > 20, "Expected the admin pages.");
  });

  test("row 1: every admin page that calls showToast loads admin-toasts.js", () => {
    const offenders = pages.filter((page) => missingBridge(page, read(page)));
    assert.deepEqual(
      offenders,
      [],
      `${GUIDE} row 1: these pages call showToast without loading ${BRIDGE_FILE}.`,
    );
  });
});

describe(`${GUIDE} each scan can fail`, () => {
  test("row 1: a page that calls showToast and does not load the bridge is found", () => {
    const broken = '<script src="assets/js/admin-http.js"></script><script>showToast("Saved");</script>';
    assert.ok(missingBridge("admin/x/index.html", broken, () => ""));
  });

  test("row 1: a page that loads the bridge is not found", () => {
    const fine = '<script src="../assets/js/admin-toasts.js"></script><script>showToast("Saved");</script>';
    assert.ok(!missingBridge("admin/x/index.html", fine, () => ""));
  });

  test("row 1: a page with no toast call is not found", () => {
    assert.ok(!missingBridge("admin/x/index.html", "<p>plain</p>", () => ""));
  });
});
