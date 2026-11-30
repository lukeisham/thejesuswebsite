// Guide test for setup/ARCHITECTURE/drafts.md ("Cross-module behaviour", row 1).
//
// This file does not test behaviour. It reads source files as text and fails
// when code breaks a rule that the guide states. Each check is a pure function
// of the file texts, so the "each scan can fail" block can feed it a broken copy.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const { read } = require("./helpers/page-contract");

const GUIDE = "setup/ARCHITECTURE/drafts.md";
const MODEL = "api/models/drafts.model.js";
const SCHEMA = "database/schema.sql";
// The guide row names these tables as the ones that the list leaves out.
const LEFT_OUT = ["resources", "identifiers", "mla_sources"];

const publishableTables = (schemaText) =>
  [...schemaText.matchAll(/CREATE TABLE (\w+) \(([\s\S]*?)\n\);/g)].filter(([, , body]) => /^\s+published_draft\s/m.test(body)).map((m) => m[1]);

const draftTables = (modelText) => [...modelText.matchAll(/table: '(\w+)'/g)].map((m) => m[1]);

/** Row 1: the tables on one side only. */
function listDrift(schemaText, modelText) {
  const wanted = publishableTables(schemaText).filter((t) => !LEFT_OUT.includes(t));
  const listed = draftTables(modelText);
  return [...wanted.filter((t) => !listed.includes(t)), ...listed.filter((t) => !wanted.includes(t))];
}

describe(`${GUIDE} cross-module behaviour`, () => {
  test("row 1: the draft list names each publishable table", () => {
    assert.ok(draftTables(read(MODEL)).length > 0, `${MODEL} names no table.`);
    assert.deepEqual(listDrift(read(SCHEMA), read(MODEL)), [], `${MODEL} and ${SCHEMA} differ. Rule: ${GUIDE}, row 1.`);
  });
});

describe(`${GUIDE} each scan can fail`, () => {
  test("row 1: a dropped table is reported", () => {
    const altered = read(MODEL).replace("table: 'collections'", "table: 'other'");
    assert.deepEqual(listDrift(read(SCHEMA), altered), ["collections", "other"]);
  });
});
