// Guide test for setup/ARCHITECTURE/admin-shell.md ("Cross-module behaviour", rows 1 to 3).
//
// This file does not test behaviour. It reads source files as text and fails
// when an admin page uses the Admin helper without loading admin.js, when the
// admin and public link checks allow different protocols, or when a page copies
// the sidebar markup. Each check is a pure
// function of file text, so the "each scan can fail" block can feed it a broken
// copy.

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

const protocols = (text) => [...new Set([...text.matchAll(/["'](\w+:)["']/g)].map((m) => m[1]))].sort().join();
const adminCheck = (text) => text.match(/Admin\.isHttpUrl = function[^{]*\{([\s\S]*?)\n\};/)?.[1] ?? "";
const linksAgree = (shell, helper) => protocols(helper) !== "" && protocols(adminCheck(shell)) === protocols(helper);
const PUBLIC_CHECK = "frontend/assets/js/utils/safe-url.js";

describe(`${GUIDE} row 2: link protocols`, () => {
  test("the admin check allows what the public helper allows", () => {
    assert.ok(linksAgree(read(SHELL_FILE), read(PUBLIC_CHECK)), `${GUIDE} row 2: ${SHELL_FILE} and ${PUBLIC_CHECK} allow different protocols.`);
  });

  test("an extra protocol is rejected", () => {
    const wider = read(SHELL_FILE).replace('protocol === "https:"', 'protocol === "https:" || protocol === "ftp:"');
    assert.ok(!linksAgree(wider, read(PUBLIC_CHECK)));
  });
});

// Row 3. Known breaks (issue 537 in setup/ISSUES/issues.md). The list only
// becomes shorter.
const HAND_COPIED_SIDEBAR = [
  "admin/analytics.html",
  "admin/debate/academic-challenges/edit-[id].html",
  "admin/debate/academic-challenges/index.html",
  "admin/debate/academic-challenges/new.html",
  "admin/debate/popular-challenges/edit-[id].html",
  "admin/debate/popular-challenges/index.html",
  "admin/debate/popular-challenges/new.html",
  "admin/evidence/bulk.html",
  "admin/index.html",
  "admin/resources/apologetics.html",
  "admin/resources/events.html",
  "admin/resources/external-witnesses.html",
  "admin/resources/internal-witnesses.html",
  "admin/resources/manuscripts.html",
  "admin/resources/miracles.html",
  "admin/resources/objects.html",
  "admin/resources/ot-verses.html",
  "admin/resources/parables.html",
  "admin/resources/people.html",
  "admin/resources/places.html",
  "admin/resources/sermons-and-sayings.html",
  "admin/resources/sites.html",
  "admin/resources/sources.html",
  "admin/resources/world-events.html",
];
const copiesSidebar = (html) => /class="admin-sidebar["\s]/.test(html);

describe(`${GUIDE} row 3: one sidebar`, () => {
  test("only the listed pages hold sidebar markup", () => {
    const found = htmlFilesUnder("admin").filter((page) => copiesSidebar(read(page)));
    assert.deepEqual(
      found.sort(),
      HAND_COPIED_SIDEBAR,
      `${GUIDE} row 3: call AdminLayout.injectSidebar, and remove a converted page from the list.`,
    );
  });

  test("a copied sidebar is found", () => {
    assert.ok(copiesSidebar('<nav class="admin-sidebar" aria-label="Admin navigation">'));
    assert.ok(!copiesSidebar('<div class="admin-shell"><main></main></div>'));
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
