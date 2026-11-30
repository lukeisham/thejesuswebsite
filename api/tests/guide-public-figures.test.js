// Guide test for setup/ARCHITECTURE/public-figures.md ("Cross-module behaviour", row 1).
//
// This file does not test behaviour. It reads source files as text and fails
// when code breaks a rule that the guide states. Each check is a pure function
// of the file texts, so the "each scan can fail" block can feed it a broken copy.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

const REPO = path.resolve(__dirname, "..", "..");
const GUIDE = "setup/ARCHITECTURE/public-figures.md";
const PUBLIC_GRAMMAR = "frontend/assets/js/utils/figure-shortcodes.js";
const ADMIN_PARSER = "admin/assets/js/admin-figure-shortcodes.js";

function read(relPath) {
  return fs.readFileSync(path.join(REPO, relPath), "utf8");
}

/** The regex source that the public module writes as a string literal, unescaped. */
function publicGrammarSource(text) {
  const m = /const FIGURE_SHORTCODE_SOURCE =\s*'((?:[^'\\]|\\.)*)'/.exec(text);
  return m ? Function(`return '${m[1]}';`)() : null;
}

/** The regex source of the admin's `var FIGURE_RE = /.../g;` literal. */
function adminGrammarSource(text) {
  const m = /var FIGURE_RE = \/(.*)\/g;/.exec(text);
  return m ? m[1] : null;
}

/** Row 1: the admin parser reads the same grammar as the public module. */
function rowOneHolds(publicText, adminText) {
  const pub = publicGrammarSource(publicText);
  const adm = adminGrammarSource(adminText);
  return pub !== null && adm !== null && pub === adm;
}

describe(`${GUIDE} cross-module behaviour: the admin and public [figure] grammars match`, () => {
  test("row 1: admin-figure-shortcodes.js reads the public grammar", () => {
    assert.ok(
      rowOneHolds(read(PUBLIC_GRAMMAR), read(ADMIN_PARSER)),
      `${GUIDE} row 1: ${ADMIN_PARSER} has a [figure] grammar that differs from ${PUBLIC_GRAMMAR}. A picture inserted in the editor is read differently on the public page.`,
    );
  });
});

describe(`${GUIDE} each scan can fail`, () => {
  test("row 1: an admin grammar with one more alignment is rejected", () => {
    const publicText = read(PUBLIC_GRAMMAR);
    const adminText = read(ADMIN_PARSER);
    const broken = adminText.replace("(left|right)", "(left|right|center)");
    assert.ok(rowOneHolds(publicText, adminText));
    assert.ok(!rowOneHolds(publicText, broken), "The check accepted an admin grammar that differs.");
  });
});
