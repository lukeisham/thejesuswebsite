// Guide test for setup/ARCHITECTURE/admin-editor-parts.md ("Cross-module behaviour", rows 1 and 2).
//
// This file does not test behaviour. It reads source files as text and fails
// when a copy in the admin drifts from the file it mirrors. Each check is a pure
// function of the file texts, so the "each scan can fail" block can feed it a broken copy.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

const REPO = path.resolve(__dirname, "..", "..");
const GUIDE = "setup/ARCHITECTURE/admin-editor-parts.md";
const ADMIN_UTILS = "admin/assets/js/admin-editor-utils.js";
const PUBLIC_ESCAPE = "frontend/assets/js/utils/escape-html.js";
const JOURNAL_VALIDATION = "api/lib/journal-field-validation.js";

function read(relPath) {
  return fs.readFileSync(path.join(REPO, relPath), "utf8");
}

/** The entity map of an `ESCAPE_MAP = { … }` literal, as a plain object. */
function escapeMap(text) {
  const m = /ESCAPE_MAP = (\{[\s\S]*?\});/.exec(text);
  return m ? Function(`return ${m[1]};`)() : null;
}

/** The slug regex source of a `SLUG_PATTERN = /…/;` line. */
function slugSource(text) {
  const m = /SLUG_PATTERN = \/(.*)\/;/.exec(text);
  return m ? m[1] : null;
}

/** Row 1: the admin escapes exactly as the public helper does. */
function rowOneHolds(adminText, publicText) {
  const a = escapeMap(adminText);
  const p = escapeMap(publicText);
  return a !== null && p !== null && JSON.stringify(a) === JSON.stringify(p);
}

/** Row 2: the admin slug check equals the API's slug check. */
function rowTwoHolds(adminText, apiText) {
  const a = slugSource(adminText);
  const b = slugSource(apiText);
  return a !== null && b !== null && a === b;
}

describe(`${GUIDE} cross-module behaviour: the admin copies match the shared rules`, () => {
  test("row 1: AdminEditorUtils.esc escapes as escapeHTML does", () => {
    assert.ok(
      rowOneHolds(read(ADMIN_UTILS), read(PUBLIC_ESCAPE)),
      `${GUIDE} row 1: ESCAPE_MAP in ${ADMIN_UTILS} differs from ${PUBLIC_ESCAPE}.`,
    );
  });

  test("row 2: AdminEditorUtils.SLUG_PATTERN equals the API slug pattern", () => {
    assert.ok(
      rowTwoHolds(read(ADMIN_UTILS), read(JOURNAL_VALIDATION)),
      `${GUIDE} row 2: SLUG_PATTERN in ${ADMIN_UTILS} differs from ${JOURNAL_VALIDATION}. The form and the API would disagree on a slug.`,
    );
  });
});

describe(`${GUIDE} each scan can fail`, () => {
  test("row 1: an admin map with one entity changed is rejected", () => {
    const adminText = read(ADMIN_UTILS);
    const broken = adminText.replace('"&": "&amp;"', '"&": "&"');
    assert.ok(rowOneHolds(adminText, read(PUBLIC_ESCAPE)));
    assert.ok(!rowOneHolds(broken, read(PUBLIC_ESCAPE)), "The check accepted a changed entity.");
  });

  test("row 2: a looser admin slug pattern is rejected", () => {
    const adminText = read(ADMIN_UTILS);
    const broken = adminText.replace("SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;", "SLUG_PATTERN = /^[a-z0-9-]+$/;");
    assert.ok(rowTwoHolds(adminText, read(JOURNAL_VALIDATION)));
    assert.ok(!rowTwoHolds(broken, read(JOURNAL_VALIDATION)), "The check accepted a different slug pattern.");
  });
});
