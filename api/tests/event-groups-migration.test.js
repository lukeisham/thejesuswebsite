// Migration 128 adds event_group and lists each events record once.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { applyMigration } = require("../lib/migrations");
const { createTestDb } = require("./helpers/db");

test("each unlisted events record joins the end of the Events list", () => {
  const db = createTestDb();
  db.exec("ALTER TABLE evidence DROP COLUMN event_group");
  const add = db.prepare("INSERT INTO evidence (title, slug, gospel_category) VALUES ('Invented', ?, ?)");
  const listed = add.run("listed", "events").lastInsertRowid;
  add.run("unlisted", "events");
  add.run("other", "miracles");
  db.prepare("INSERT INTO resources (list_key, resource_title, sort_order, evidence_id) VALUES ('events', 'Invented', 4, ?)").run(listed);

  applyMigration(db, "128_add_event_groups.sql");

  assert.deepEqual(
    db.prepare("SELECT resource_url, sort_order FROM resources WHERE list_key = 'events' ORDER BY sort_order").all(),
    [{ resource_url: null, sort_order: 4 }, { resource_url: "/evidence/unlisted", sort_order: 5 }],
  );
});
