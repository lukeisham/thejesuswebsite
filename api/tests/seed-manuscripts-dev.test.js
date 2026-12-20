// Tests for scripts/seed-manuscripts-dev.js — invented fixture database
// only. Seeding twice adds nothing the second time, and the production
// guard refuses before writing anything.

process.env.DB_PATH = ":memory:";

const { test, describe, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const { createTestDb } = require("./helpers/db");
const { seedManuscriptsDev, SEED_COUNT } = require("../scripts/seed-manuscripts-dev");

let db;

beforeEach(() => {
  db = createTestDb();
});

const manuscriptCount = () =>
  db
    .prepare(
      "SELECT COUNT(*) AS total FROM identifiers WHERE manuscript_number IS NOT NULL OR manuscript_title IS NOT NULL",
    )
    .get().total;

describe("seed-manuscripts-dev", () => {
  test("seeds at least 35 invented manuscripts across BC, ranges and undated", () => {
    const result = seedManuscriptsDev(db, { env: {} });
    assert.equal(result.created, SEED_COUNT);
    assert.ok(SEED_COUNT >= 35);
    assert.equal(manuscriptCount(), SEED_COUNT);

    const published = db
      .prepare("SELECT COUNT(*) AS total FROM identifiers WHERE published_draft = 1")
      .get().total;
    assert.ok(published > 30, "public list crosses one 30-item batch");
    assert.ok(
      db.prepare("SELECT COUNT(*) AS total FROM identifiers WHERE manuscript_date_start_year < 0").get().total > 0,
    );
    assert.ok(
      db.prepare("SELECT COUNT(*) AS total FROM identifiers WHERE manuscript_date_end_year IS NOT NULL").get().total > 0,
    );
    assert.ok(
      db.prepare("SELECT COUNT(*) AS total FROM identifiers WHERE manuscript_date_start_year IS NULL").get().total > 0,
    );
    assert.equal(
      db.prepare("SELECT COUNT(*) AS total FROM identifier_links").get().total,
      SEED_COUNT,
    );

    const evidence = db
      .prepare("SELECT id, description FROM evidence WHERE slug = 'invented-manuscript-mention'")
      .get();
    assert.equal(evidence.id, result.evidenceId);
    assert.match(evidence.description, /\[id:\d+\]/);
    assert.equal(
      db.prepare("SELECT COUNT(*) AS total FROM evidence_identifiers WHERE evidence_id = ?").get(evidence.id).total,
      1,
    );
  });

  test("seeding twice adds nothing the second time", () => {
    seedManuscriptsDev(db, { env: {} });
    const second = seedManuscriptsDev(db, { env: {} });
    assert.equal(second.created, 0);
    assert.equal(second.existing, SEED_COUNT);
    assert.equal(manuscriptCount(), SEED_COUNT);
    assert.equal(db.prepare("SELECT COUNT(*) AS total FROM evidence").get().total, 1);
    assert.equal(db.prepare("SELECT COUNT(*) AS total FROM identifier_links").get().total, SEED_COUNT);
  });

  test("the production guard refuses before writing anything", () => {
    assert.throws(
      () => seedManuscriptsDev(db, { env: { NODE_ENV: "production" } }),
      /NODE_ENV=production/,
    );
    assert.throws(
      () => seedManuscriptsDev(db, { env: {}, dbPath: "/var/www/thejesuswebsite/database/thejesuswebsite.db" }),
      /refuses to seed/,
    );
    assert.throws(
      () => seedManuscriptsDev(db, { env: { DB_PATH: "/srv/production.db" } }),
      /refuses to seed/,
    );
    assert.equal(manuscriptCount(), 0);
    assert.equal(db.prepare("SELECT COUNT(*) AS total FROM evidence").get().total, 0);
  });
});
