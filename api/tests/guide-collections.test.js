// Guide test for setup/ARCHITECTURE/collections.md ("Cross-module behaviour", rows 1 to 3).
//
// This file does not test behaviour. It reads source files as text and fails
// when code breaks a rule that the guide states. Each check is a pure function
// of the file texts, so the "each scan can fail" block can feed it a broken copy.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

const REPO = path.resolve(__dirname, "..", "..");
const GUIDE = "setup/ARCHITECTURE/collections.md";
const MODEL = "api/models/collection.model.js";
const PUBLISH = "api/routes/publish.js";
const SCHEMA = "database/schema.sql";
const LISTS = ["api/models/content.model.js", "api/models/drafts.model.js"];
const COLUMNS = ["id", "slug", "title", "published_draft", "updated_at"];

function read(relPath) {
  return fs.readFileSync(path.join(REPO, relPath), "utf8");
}

function rowOneHolds(modelText, publishText) {
  const writable = modelText.match(/const WRITABLE_COLUMNS = \[([^\]]*)\]/)?.[1] ?? "";
  return writable.includes("'published_draft'") && /\bcollections: collectionModel\b/.test(publishText);
}

/** Row 2: the table has each listed column, and each list names the table. */
function rowTwoHolds(schemaText, listTexts) {
  const body = schemaText.match(/CREATE TABLE collections \(([\s\S]*?)\n\);/)?.[1] ?? "";
  return (
    COLUMNS.every((column) => new RegExp(`^\\s+${column}\\s`, "m").test(body)) &&
    listTexts.every((text) => /table: 'collections'/.test(text))
  );
}

function rowThreeHolds(modelText) {
  const publicRead = modelText.match(/function getBySlug\([\s\S]*?\n}\n/)?.[0] ?? "";
  return /AND e\.published_draft = 1/.test(publicRead);
}

describe(`${GUIDE} cross-module behaviour`, () => {
  test(`row 1: ${PUBLISH} can publish through ${MODEL}`, () => {
    assert.ok(rowOneHolds(read(MODEL), read(PUBLISH)), `${MODEL} must write published_draft, and ${PUBLISH} must map collections to it. Rule: ${GUIDE}, row 1.`);
  });

  test("row 2: the dashboard lists find the table and its columns", () => {
    assert.ok(rowTwoHolds(read(SCHEMA), LISTS.map(read)), `${SCHEMA} or ${LISTS.join(", ")} no longer matches the collections table. Rule: ${GUIDE}, row 2.`);
  });

  test(`row 3: the public read in ${MODEL} filters draft evidence`, () => {
    assert.ok(rowThreeHolds(read(MODEL)), `${MODEL} getBySlug must keep only evidence with published_draft = 1. Rule: ${GUIDE}, row 3.`);
  });
});

describe(`${GUIDE} each scan can fail`, () => {
  test("row 1: a model that cannot write published_draft is rejected", () => {
    const altered = read(MODEL).replace("    'published_draft',\n", "");
    assert.ok(!rowOneHolds(altered, read(PUBLISH)));
  });

  test("row 2: a list that drops the table is rejected", () => {
    const altered = LISTS.map(read).map((text) => text.replace("table: 'collections'", "table: 'other'"));
    assert.ok(!rowTwoHolds(read(SCHEMA), altered));
  });

  test("row 3: a public read without the evidence filter is rejected", () => {
    const altered = read(MODEL).replace(" AND e.published_draft = 1", "");
    assert.ok(!rowThreeHolds(altered));
  });
});
