// Guide test for setup/ARCHITECTURE/public-routing.md ("Cross-module behaviour", rows 1 to 3).
//
// This file does not test behaviour. It reads source files as text and fails
// when code breaks a rule that the guide states. Each check is a pure function
// of the file texts, so the "each scan can fail" block can feed it a broken copy.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");

const REPO = path.resolve(__dirname, "..", "..");
const GUIDE = "setup/ARCHITECTURE/public-routing.md";
const CSS_DIR = "frontend/assets/css";
const SIDEBAR_JS = "frontend/assets/js/sidebar.js";
const ADMIN_LINK = 'href="/admin/"';

function read(relPath) {
  return fs.readFileSync(path.join(REPO, relPath), "utf8");
}

/** Every .css file below `relDir`, as repo-relative paths. */
function cssFilesUnder(relDir) {
  const out = [];
  for (const entry of fs.readdirSync(path.join(REPO, relDir), { withFileTypes: true })) {
    const rel = path.posix.join(relDir, entry.name);
    if (entry.isDirectory()) out.push(...cssFilesUnder(rel));
    else if (entry.name.endsWith(".css")) out.push(rel);
  }
  return out;
}

/** True when some stylesheet defines a selector with this class name. */
function stylesheetDefines(cssTexts, className) {
  const selector = new RegExp(`\\.${className.replace(/[-]/g, "\\-")}(?![\\w-])`);
  return cssTexts.some((text) => selector.test(text));
}

const REQUIRED_CLASSES = ["nav-item--active", "sidebar--open", "sidebar--closed"];

/** Row 1: every class the sidebar scripts apply is defined by a stylesheet. */
function rowOneHolds(cssTexts) {
  return REQUIRED_CLASSES.every((name) => stylesheetDefines(cssTexts, name));
}

describe(`${GUIDE} cross-module behaviour: the sidebar classes exist in the stylesheets`, () => {
  test("row 1: the sidebar classes are defined under frontend/assets/css", () => {
    const cssTexts = cssFilesUnder(CSS_DIR).map(read);
    for (const name of REQUIRED_CLASSES) {
      assert.ok(
        stylesheetDefines(cssTexts, name),
        `${GUIDE} row 1: no stylesheet under ${CSS_DIR} defines .${name}. The sidebar applies it, so the menu has no style.`,
      );
    }
  });
});

/** The tracked public HTML files, as [repo-relative path, text] pairs. */
function publicPages() {
  return execFileSync("git", ["ls-files", "frontend/*.html"], { cwd: REPO, encoding: "utf8" })
    .split("\n")
    .filter(Boolean)
    .map((file) => [file, read(file)]);
}

/** Row 2: every place, as file:line, where a public page holds the Admin link. */
function adminLinksIn(pages) {
  return pages.flatMap(([file, text]) =>
    text.split("\n").flatMap((line, index) => (line.includes(ADMIN_LINK) ? [`${file}:${index + 1}`] : [])),
  );
}

/** Row 2: the sidebar script builds the Admin item. */
function sidebarAddsAdmin(source) {
  return ['"/admin/"', "nav-item--admin", "appendChild"].every((part) => source.includes(part));
}

describe(`${GUIDE} cross-module behaviour: only the sidebar script holds the Admin item`, () => {
  test("row 2: no public HTML file holds the Admin link", () => {
    const pages = publicPages();
    assert.ok(pages.length > 0, "The scan found no HTML file.");
    assert.deepEqual(adminLinksIn(pages), [], `${GUIDE} row 2: remove the Admin link. ${SIDEBAR_JS} adds it.`);
  });

  test("row 2: sidebar.js adds the Admin item", () => {
    assert.ok(sidebarAddsAdmin(read(SIDEBAR_JS)), `${GUIDE} row 2: ${SIDEBAR_JS} does not add the Admin item.`);
  });
});

/** Row 3: every data-nav value that is no link of its page's sidebar, as file:value. */
function navMissesIn(pages) {
  return pages.flatMap(([file, text]) => {
    const value = text.match(/<body[^>]*\sdata-nav="([^"]*)"/)?.[1];
    if (value === undefined) return [];
    const sidebar = text.match(/<nav class="sidebar"[\s\S]*?<\/nav>/)?.[0] ?? "";
    return sidebar.includes(`href="${value}"`) ? [] : [`${file}: ${value}`];
  });
}

describe(`${GUIDE} cross-module behaviour: data-nav names a menu link`, () => {
  test("row 3: each data-nav value is a link in that page's sidebar", () => {
    const pages = publicPages();
    assert.ok(pages.some(([, text]) => /<body[^>]*\sdata-nav=/.test(text)), "The scan found no data-nav page.");
    assert.deepEqual(navMissesIn(pages), [], `${GUIDE} row 3: data-nav must equal an href in the sidebar.`);
  });
});

describe(`${GUIDE} each scan can fail`, () => {
  test("row 3: a data-nav value that is no menu link is rejected", () => {
    const page = ["frontend/x.html", '<body data-nav="/nowhere">\n<nav class="sidebar"><a href="/">Home</a></nav>'];
    assert.deepEqual(navMissesIn([page]), ["frontend/x.html: /nowhere"]);
  });

  test("row 2: a page with the link, and a script without the item, are rejected", () => {
    const page = ["frontend/x.html", `<li>\n<a ${ADMIN_LINK}>Admin</a>\n</li>`];
    assert.deepEqual(adminLinksIn([page]), ["frontend/x.html:2"]);
    assert.ok(!sidebarAddsAdmin(read(SIDEBAR_JS).replace('"/admin/"', '"/"')));
  });

  test("row 1: a stylesheet without the class is rejected", () => {
    const cssTexts = cssFilesUnder(CSS_DIR).map(read);
    const withoutActive = cssTexts.map((text) => text.replace(/\.nav-item--active/g, ".nav-item-off"));
    assert.ok(rowOneHolds(cssTexts));
    assert.ok(!rowOneHolds(withoutActive), "The check accepted stylesheets with no nav-item--active selector.");
  });
});
