const { test } = require("node:test");
const assert = require("node:assert/strict");
const { checkSchema } = require("../scripts/check-schema");
const Database = require("better-sqlite3");
const { prepareDatabase } = require("../lib/migrations");

// As a deploy builds it, with every migration recorded.
const newDatabase = () => {
  const db = new Database(":memory:");
  prepareDatabase(db);
  return db;
};

const run = (db) => {
  const lines = [];
  return { code: checkSchema(db, (line) => lines.push(line)), lines };
};

test("a database built from schema.sql passes", () => {
  const { code, lines } = run(newDatabase());
  assert.equal(code, 0);
  assert.equal(lines.at(-1), "Schema check passed.");
});

test("a missing, an extra and a changed part are reported", () => {
  const db = newDatabase();
  db.exec("DROP INDEX idx_analytics_visited_at; ALTER TABLE maps ADD COLUMN invented TEXT; DROP TRIGGER evidence_updated_at");
  db.exec("CREATE TRIGGER evidence_updated_at AFTER DELETE ON evidence BEGIN SELECT 1; END");
  const { code, lines } = run(db);
  assert.equal(code, 1);
  for (const line of ["missing: index idx_analytics_visited_at", "extra: maps column invented", "different: trigger evidence_updated_at"]) {
    assert.ok(lines.includes(line), `No line "${line}" in ${lines.join(" | ")}`);
  }
});

test("a migration that is not recorded, and a row that points to nothing, are reported", () => {
  const db = newDatabase();
  db.pragma("foreign_keys = OFF");
  db.exec("DELETE FROM schema_migrations WHERE filename = '106_group_people_list.sql'");
  db.exec("INSERT INTO collection_evidence (collection_id, evidence_id) VALUES (999001, 999002)");
  const { code, lines } = run(db);
  assert.equal(code, 1);
  assert.ok(lines.includes("not recorded: 106_group_people_list.sql"), lines.join(" | "));
  assert.equal(lines.filter((line) => line.startsWith("broken link: collection_evidence")).length, 2, lines.join(" | "));
});
