// Smoke tests for models/relations/linked-number.js against an in-memory database (TEST-4).
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { createTestDb } = require("./helpers/db");

const db = createTestDb();
const configPath = require.resolve("../config");
require.cache[configPath] = { id: configPath, filename: configPath, loaded: true, exports: db };
const { NUMBER_COLUMNS, readNumber, saveNumber } = require("../models/relations/linked-number");
const { IDENTIFIER_KINDS } = require("../lib/record-identifiers");

test("the number columns are the identifier kinds", () => {
  assert.deepEqual([...NUMBER_COLUMNS].sort(), IDENTIFIER_KINDS.map((kind) => kind.column).sort());
});

test("saves, changes and clears a number, and keeps a row's other numbers", () => {
  const id = Number(db.prepare("INSERT INTO context_essays (slug) VALUES ('invented')").run().lastInsertRowid);
  saveNumber("context_essay", id, "doi", " 10.1000/a ");
  assert.equal(readNumber("context_essay", id, "doi"), "10.1000/a");
  db.exec("UPDATE identifiers SET viaf_number = '1' WHERE doi = '10.1000/a'");
  saveNumber("context_essay", id, "doi", "10.1000/b");
  assert.equal(readNumber("context_essay", id, "doi"), "10.1000/b");
  assert.equal(db.prepare("SELECT doi FROM identifiers WHERE viaf_number = '1'").pluck().get(), null);
  saveNumber("context_essay", id, "doi", "");
  assert.equal(readNumber("context_essay", id, "doi"), null);
  assert.throws(() => saveNumber("context_essay", id, "title", "x"), /Unknown linked number/);
});
