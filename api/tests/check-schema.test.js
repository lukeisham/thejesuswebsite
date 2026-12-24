const { test } = require("node:test");
const assert = require("node:assert/strict");
const { checkSchema } = require("../scripts/check-schema");
const { createSchemaDb } = require("./helpers/db");

const run = (db) => {
  const lines = [];
  return { code: checkSchema(db, (line) => lines.push(line)), lines };
};

test("a database built from schema.sql passes", () => {
  const { code, lines } = run(createSchemaDb());
  assert.equal(code, 0);
  assert.equal(lines.at(-1), "Schema check passed.");
});

test("a missing, an extra and a changed part are reported", () => {
  const db = createSchemaDb();
  db.exec("DROP INDEX idx_analytics_page; ALTER TABLE maps ADD COLUMN invented TEXT; DROP TRIGGER evidence_updated_at");
  db.exec("CREATE TRIGGER evidence_updated_at AFTER DELETE ON evidence BEGIN SELECT 1; END");
  const { code, lines } = run(db);
  assert.equal(code, 1);
  for (const line of ["missing: index idx_analytics_page", "extra: maps column invented", "different: trigger evidence_updated_at"]) {
    assert.ok(lines.includes(line), `No line "${line}" in ${lines.join(" | ")}`);
  }
});
