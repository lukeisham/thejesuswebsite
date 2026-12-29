// Migrations 167 and 168 on a database as it was before them, with words that the
// admin edited. They run once on the live database, so a lost word stays lost.

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { createSchemaDb } = require("./helpers/db");

const sql = (file) => fs.readFileSync(path.resolve(__dirname, "..", "..", "database", "migrations", file), "utf8");

function oldDatabase() {
  const db = createSchemaDb();
  db.exec("DELETE FROM collections; DROP TABLE collection_items; ALTER TABLE collections DROP COLUMN summary");
  db.prepare("UPDATE collection_pages SET heading = ? WHERE page_key = 'rembrandt'").run("Edited heading");
  db.prepare("UPDATE collection_pages SET slides = json_set(slides, '$[0].title', ?) WHERE page_key = 'rembrandt'")
    .run("Edited slide title");
  db.prepare("INSERT INTO page_cards (card_url, title, description) VALUES (?, ?, ?)")
    .run("/collections/old-testament-prophecies.html", "Card", "{count} edited card words.");
  db.prepare("INSERT INTO collections (slug, title) VALUES ('mine', 'Mine')").run();
  db.prepare("INSERT INTO evidence (title, slug, published_draft) VALUES ('A', 'a-record', 1)").run();
  db.exec(`INSERT INTO collection_evidence (collection_id, evidence_id, sort_order)
           SELECT c.id, e.id, 1 FROM collections c, evidence e WHERE c.slug = 'mine' AND e.slug = 'a-record'`);
  return db;
}

const itemsOf = (db, slug) =>
  db.prepare(
    `SELECT i.* FROM collection_items i JOIN collections c ON c.id = i.collection_id
     WHERE c.slug = ? ORDER BY i.sort_order, i.id`,
  ).all(slug);

test("the migrations carry the edited words, the 17 slides and the old links", () => {
  const db = oldDatabase();
  db.exec(sql("167_add_collection_items.sql"));
  db.exec(sql("168_move_hand_written_collections.sql"));

  const show = db.prepare("SELECT * FROM collections WHERE slug = 'rembrandt'").get();
  assert.equal(show.title, "Edited heading");
  assert.equal(show.kind, "slideshow");
  assert.equal(show.published_draft, 1);

  const slides = itemsOf(db, "rembrandt");
  assert.equal(slides.length, 17);
  assert.equal(JSON.parse(slides[0].data).title, "Edited slide title");
  assert.match(JSON.parse(slides[16].data).image, /when-i-take-away-their-sins/);

  const prophecies = db.prepare("SELECT summary FROM collections WHERE slug = 'old-testament-prophecies'").get();
  assert.equal(prophecies.summary, "edited card words.");
  assert.deepEqual(itemsOf(db, "old-testament-prophecies").map((item) => item.list_key), ["ot-predictions"]);
  assert.deepEqual(itemsOf(db, "mine").map((item) => item.record_type), ["evidence"]);
});

test("a second run of migration 168 changes nothing", () => {
  const db = oldDatabase();
  db.exec(sql("167_add_collection_items.sql"));
  db.exec(sql("168_move_hand_written_collections.sql"));
  const count = () => db.prepare("SELECT (SELECT COUNT(*) FROM collections) || ':' || COUNT(*) FROM collection_items").pluck().get();
  const before = count();
  db.exec(sql("168_move_hand_written_collections.sql"));
  assert.equal(count(), before);
});
