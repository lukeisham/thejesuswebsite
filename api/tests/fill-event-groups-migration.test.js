// Migration 178 gives each events record the group of its arbor lane.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { createTestDb } = require("./helpers/db");
const { applyMigration } = require("../lib/migrations");

test("fills an empty group of an events record and nothing else", () => {
  const db = createTestDb();
  const insert = db.prepare("INSERT INTO evidence (title, slug, gospel_category, event_group) VALUES (@slug, @slug, @category, @group)");
  insert.run({ slug: "the-birth-of-jesus", category: "events", group: null });
  insert.run({ slug: "the-great-commission", category: "events", group: null });
  insert.run({ slug: "pentecost", category: "events", group: "in-the-shadow" });
  insert.run({ slug: "the-transfiguration", category: null, group: null });

  applyMigration(db, "178_fill_event_groups.sql");

  const groups = db.prepare("SELECT slug, event_group FROM evidence ORDER BY id").all().map((r) => [r.slug, r.event_group]);
  assert.deepStrictEqual(groups, [
    ["the-birth-of-jesus", "birth-and-childhood"],
    ["the-great-commission", "resurrection-and-ascension"],
    ["pentecost", "in-the-shadow"],
    ["the-transfiguration", null],
  ]);
});
