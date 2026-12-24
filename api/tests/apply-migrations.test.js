const { test } = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");
const { spawnSync } = require("child_process");
const Database = require("better-sqlite3");
const { migrate } = require("../scripts/apply-migrations");

const SCRIPT = path.join(__dirname, "..", "scripts", "apply-migrations.js");

test("an empty database is built once, and a second run changes nothing", () => {
  const db = new Database(":memory:");
  const lines = [];
  migrate(db, (line) => lines.push(line));
  assert.ok(db.prepare("SELECT COUNT(*) FROM maps").pluck().get() > 0);
  const before = db.prepare("SELECT total_changes()").pluck().get();
  assert.deepEqual(migrate(db, (line) => lines.push(line)), []);
  assert.equal(db.prepare("SELECT total_changes()").pluck().get(), before);
  assert.deepEqual(lines, ["New database: built from schema.sql, every migration recorded.", "No migration to apply.", "No migration to apply."]);
});

test("a run without --db is refused", () => {
  const { status, stderr } = spawnSync(process.execPath, [SCRIPT], { encoding: "utf8" });
  assert.equal(status, 2);
  assert.match(stderr, /^Usage:/);
});
