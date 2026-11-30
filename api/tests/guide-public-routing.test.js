// Guide test for setup/ARCHITECTURE/public-routing.md ("Cross-module behaviour", row 1).
//
// This file does not test behaviour. It reads source files as text and fails
// when code breaks a rule that the guide states. Each check is a pure function
// of the file texts, so the "each scan can fail" block can feed it a broken copy.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

const REPO = path.resolve(__dirname, "..", "..");
const GUIDE = "setup/ARCHITECTURE/public-routing.md";
const CSS_DIR = "frontend/assets/css";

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

const REQUIRED_CLASSES = ["nav-item--active", "sidebar--open"];

/** Row 1: every class the sidebar scripts apply is defined by a stylesheet. */
function rowOneHolds(cssTexts) {
  return REQUIRED_CLASSES.every((name) => stylesheetDefines(cssTexts, name));
}

describe(`${GUIDE} cross-module behaviour: the sidebar classes exist in the stylesheets`, () => {
  test("row 1: nav-item--active and sidebar--open are defined under frontend/assets/css", () => {
    const cssTexts = cssFilesUnder(CSS_DIR).map(read);
    for (const name of REQUIRED_CLASSES) {
      assert.ok(
        stylesheetDefines(cssTexts, name),
        `${GUIDE} row 1: no stylesheet under ${CSS_DIR} defines .${name}. The sidebar applies it, so the menu has no style.`,
      );
    }
  });
});

describe(`${GUIDE} each scan can fail`, () => {
  test("row 1: a stylesheet without the class is rejected", () => {
    const cssTexts = cssFilesUnder(CSS_DIR).map(read);
    const withoutActive = cssTexts.map((text) => text.replace(/\.nav-item--active/g, ".nav-item-off"));
    assert.ok(rowOneHolds(cssTexts));
    assert.ok(!rowOneHolds(withoutActive), "The check accepted stylesheets with no nav-item--active selector.");
  });
});
