// Guide test for setup/ARCHITECTURE/database.md ("Cross-module behaviour").
//
// Fails when code breaks a rule that the guide states. Most checks read source
// files as text. Rows 1, 3 and 11 run the SQL in memory, because a text scan
// cannot tell what a database holds after it. Each check takes its input as an
// argument or a change, so that a test can prove that it fails.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const { read } = require("./helpers/page-contract");
const { createSchemaDb, createTestDb } = require("./helpers/db");
const { execFileSync } = require("child_process");
const { statSync, readdirSync } = require("fs");
const Database = require("better-sqlite3");
const { KNOWN_DRIFT, schemaDrift } = require("../lib/schema-shape");
const path = require("path");

const REPO = path.resolve(__dirname, "..", "..");
const GUIDE = "setup/ARCHITECTURE/database.md";
const SCHEMA = "database/schema.sql";
const DEPLOY = "deploy.sh";
// Tables whose migration rows schema.sql lacks (TEST-10). Empty: every such table is seeded.
// A new entry here must be a known, listed gap, and the list only shrinks.
const SEED_GAPS = {};

const migrations = () =>
  execFileSync("git", ["ls-files", "database/migrations/*.sql"], { cwd: REPO, encoding: "utf8" }).split("\n").filter(Boolean);

// A table rebuild copies rows into "<table>_new", an "_fts" insert rebuilds an
// index, and an INSERT ... SELECT copies rows that already exist (migration
// 059 copying external_url into identifier_links). None of them seeds a row a
// new database lacks; only INSERT ... VALUES does. A temporary table that the same
// migration creates ends with its connection, so no database keeps its rows.
const temporaryTables = (sql) =>
  [...sql.matchAll(/^CREATE TEMP(?:ORARY)? TABLE (?:IF NOT EXISTS )?(\w+)/gm)].map((m) => m[1]);

const seededTables = (sql) =>
  [...sql.matchAll(/^INSERT (?:OR IGNORE )?INTO (\w+)[\s\S]*?;/gm)]
    .filter((m) => /\bVALUES\b/.test(m[0]))
    .map((m) => m[1])
    .filter((t) => !/_(new|fts)$/.test(t) && !temporaryTables(sql).includes(t));

const unseeded = (migrationTexts, schemaText) => {
  const wanted = [...new Set(migrationTexts.flatMap(seededTables))];
  return wanted.filter((t) => !new RegExp(`^INSERT (?:OR IGNORE )?INTO ${t}\\b`, "m").test(schemaText));
};

const marksFreshMigrations = (deploy) =>
  /if \[ "\$DB_IS_NEW" = true \]; then[^\n]*\n(?:[^\n]*\n)??\s*sqlite3 "\$DB_FILE" "INSERT OR IGNORE INTO schema_migrations/.test(deploy);

const skippedPrefixes = (deploy) => [...deploy.matchAll(/\[\[ "\$fname" == (\d{3}_)\* \]\] && continue/g)].map((m) => m[1]);

/** Row 3: tables whose published_draft accepts another value or does not start at 0. */
function openTables(db) {
  const tables = db.prepare("SELECT name, sql FROM sqlite_master WHERE type = 'table' AND sql LIKE '%published_draft%'").all();
  return {
    count: tables.length,
    bad: tables.filter((t) => !/published_draft\s+INTEGER DEFAULT 0 CHECK \(published_draft IN \(0, 1\)\)/.test(t.sql)).map((t) => t.name),
  };
}

/**
 * Row 1: the tables that change when the data-only migrations run on a new
 * database. A table count misses a stale value and a row written by
 * WITH ... INSERT, so this runs the SQL. A migration that changes the structure
 * is left to the table scan above, because schema.sql already has its result.
 */
function changedByReplay(db, migrationTexts) {
  const tables = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '%\\_fts%' ESCAPE '\\'").pluck().all();
  const snapshot = () =>
    tables.map((table) => {
      const columns = db.prepare("SELECT name FROM pragma_table_info(?) WHERE name NOT IN ('id', 'created_at', 'updated_at')").pluck().all(table);
      return JSON.stringify(db.prepare(`SELECT ${columns.join(", ")} FROM ${table}`).raw().all().map((row) => JSON.stringify(row)).sort());
    });
  const before = snapshot();
  for (const text of migrationTexts) {
    const sql = text.replace(/--.*$/gm, "").replace(/^\..*$/gm, "");
    if (!/\b(ALTER TABLE|CREATE (?!TEMP)|DROP (TABLE|INDEX|TRIGGER|VIEW))/i.test(sql)) db.exec(sql);
  }
  const after = snapshot();
  return tables.filter((table, i) => before[i] !== after[i]);
}

// deploy.sh never runs the skipped files (row 2), so their rows are no part of the rule.
const replayed = () => migrations().filter((file) => !/\/00[15]_/.test(file)).map(read);

describe(`${GUIDE} cross-module behaviour`, () => {
  test("row 1: deploy.sh records the migrations of a new database without running them", () => {
    assert.ok(marksFreshMigrations(read(DEPLOY)), `${DEPLOY} changed how it builds a new database. Rule: ${GUIDE}, row 1.`);
  });

  test("row 1: schema.sql inserts the rows that migrations insert, except the known gaps", () => {
    assert.ok(migrations().length > 0, "No migration found.");
    assert.deepEqual(unseeded(migrations().map(read), read(SCHEMA)), Object.keys(SEED_GAPS), `A new database lacks migration rows, or a known gap is fixed. Rule: ${GUIDE}, row 1.`);
  });

  test("row 1: the data migrations change nothing on a new database", () => {
    assert.ok(replayed().length > 0, "No migration found.");
    assert.deepEqual(changedByReplay(createSchemaDb(), replayed()), [], `${SCHEMA} lacks rows or holds old values in these tables. Rule: ${GUIDE}, row 1.`);
  });

  test("row 2: deploy.sh skips exactly 001_ and 005_", () => {
    assert.deepEqual(skippedPrefixes(read(DEPLOY)), ["001_", "005_"], `${DEPLOY} skips other migrations. Rule: ${GUIDE}, row 2 and MIG-8.`);
  });

  test("row 3: each published_draft column is limited and starts at 0", () => {
    const { count, bad } = openTables(createTestDb());
    assert.ok(count > 0, "No table has published_draft.");
    assert.deepEqual(bad, [], `${SCHEMA} leaves these tables open. Rule: ${GUIDE}, row 3.`);
  });
});

describe(`${GUIDE} each scan can fail`, () => {
  test("row 1: a deploy that runs migrations on a new database, and a new seed, are reported", () => {
    assert.ok(!marksFreshMigrations(read(DEPLOY).replace("INSERT OR IGNORE INTO schema_migrations", "SELECT 1 FROM schema_migrations")));
    assert.deepEqual(unseeded(["INSERT INTO sources (id) VALUES (1);"], read(SCHEMA)), ["sources"]);
    assert.deepEqual(unseeded(["INSERT OR IGNORE INTO identifier_links (identifier_id) SELECT id FROM identifiers;"], read(SCHEMA)), []);
    const temporary = "CREATE TEMP TABLE staged (id);\nINSERT INTO staged VALUES (1);";
    assert.deepEqual(unseeded([temporary], read(SCHEMA)), []);
    assert.deepEqual(unseeded([`${temporary}\nINSERT INTO sources (id) VALUES (1);`], read(SCHEMA)), ["sources"]);
    assert.deepEqual(unseeded([temporary, "INSERT INTO staged VALUES (1);"], read(SCHEMA)), ["staged"]);
  });

  test("row 1: an old value and a missing row are reported", () => {
    const newer = "UPDATE maps SET image_path = 'newer.svg' WHERE map_key = 'judea';";
    const added = "WITH row(k) AS (VALUES ('invented')) INSERT INTO maps (map_key, map_name) SELECT k, k FROM row;";
    assert.deepEqual(changedByReplay(createSchemaDb(), [newer]), ["maps"]);
    assert.deepEqual(changedByReplay(createSchemaDb(), [added]), ["maps"]);
  });

  test("row 2: a new skip is seen", () => {
    const altered = `${read(DEPLOY)}\n[[ "$fname" == 009_* ]] && continue\n`;
    assert.deepEqual(skippedPrefixes(altered), ["001_", "005_", "009_"]);
  });

  test("row 3: an unlimited column is reported", () => {
    const db = createTestDb();
    db.exec("CREATE TABLE loose (published_draft INTEGER)");
    assert.deepEqual(openTables(db).bad, ["loose"]);
  });
});

describe(`setup/ARCHITECTURE/database.md row 5: abstract and footnotes stay out of FTS`, () => {
  test("no fts5 table in schema.sql lists abstract or footnote columns", () => {
    const schema = read("database/schema.sql");
    const ftsBlocks = schema.match(/CREATE VIRTUAL TABLE[\s\S]*?\);/g) || [];
    assert.ok(ftsBlocks.length > 0, "schema.sql has no FTS tables to scan.");
    for (const block of ftsBlocks) {
      assert.ok(
        !/abstract|footnote/i.test(block),
        `Row 5 of setup/ARCHITECTURE/database.md: an FTS table in database/schema.sql lists abstract or footnote columns:\n${block}`,
      );
    }
  });
});

// ── Manuscripts ──────────────────────────────────────────────────
const fsMs = require("fs");
const pathMs = require("path");
const readMs = (rel) => {
  const full = pathMs.resolve(__dirname, "..", "..", rel);
  return fsMs.existsSync(full) ? fsMs.readFileSync(full, "utf8") : "";
};
const lineMs = (text, needle) => {
  const at = text.indexOf(needle);
  return at === -1 ? "not found" : text.slice(0, at).split("\n").length;
};
const msgMs = (rule, file, text, needle) =>
  `${file}:${lineMs(text, needle)} lacks "${needle}". Rule: ${GUIDE}, ${rule}.`;

const MS_MIGRATION = "database/migrations/059_manuscript_registry.sql";
const MS_COLUMNS = [
  "manuscript_date_display", "manuscript_date_start_year", "manuscript_date_end_year",
  "manuscript_description", "manuscript_number_key", "identifier_links",
];
const registryShape = (text) =>
  MS_COLUMNS.every((name) => text.includes(name)) &&
  /UNIQUE[^;]*manuscript_number_key|manuscript_number_key[^;]*UNIQUE/i.test(text) &&
  /CREATE (?:UNIQUE )?INDEX[^;]*manuscript_date_start_year/i.test(text);
const migrationCopiesLinks = (text) =>
  /INSERT (?:OR IGNORE )?INTO identifier_links/i.test(text) &&
  text.includes("external_url") &&
  (/NOT EXISTS/i.test(text) || /OR IGNORE/i.test(text)) &&
  /https?:/i.test(text);

describe(`${GUIDE} row 6: manuscript registry schema`, () => {
  test("schema.sql and migration 059 agree on columns, table and indexes", () => {
    const schema = readMs(SCHEMA);
    const migration = readMs(MS_MIGRATION);
    assert.ok(registryShape(schema), msgMs("row 6", SCHEMA, schema, "identifier_links"));
    assert.ok(registryShape(migration), msgMs("row 6", MS_MIGRATION, migration, "identifier_links"));
  });
  test("migration 059 copies external_url into links idempotently", () => {
    const migration = readMs(MS_MIGRATION);
    assert.ok(migrationCopiesLinks(migration), msgMs("row 6", MS_MIGRATION, migration, "identifier_links"));
  });
  test("a missing column or a non-idempotent copy is rejected", () => {
    const migration = readMs(MS_MIGRATION);
    assert.ok(!registryShape(migration.replaceAll("manuscript_number_key", "manuscript_key")));
    assert.ok(!migrationCopiesLinks(migration.replace(/NOT EXISTS/gi, "EXISTS").replace(/OR IGNORE/gi, "")));
  });
});

// ── Pictures guide rows ─────────────────────────────────────────
{
  const fsPic = require("fs");
  const pathPic = require("path");
  const rootPic = pathPic.resolve(__dirname, "..", "..");
  const GUIDE_PIC = "setup/ARCHITECTURE/database.md";
  const FILES_PIC = {"migration": "database/migrations/062_pictures_registry.sql", "schema": "database/schema.sql", "guide": "setup/ARCHITECTURE/database.md"};
  const readPic = (rel) => fsPic.readFileSync(pathPic.join(rootPic, rel), "utf8");
  const textsPic = () => Object.fromEntries(
    Object.entries(FILES_PIC).map(([key, rel]) => [key, readPic(rel)]));
  const holdsPic = (t) => (t.migration.includes("CREATE TABLE IF NOT EXISTS pictures") &&
    t.schema.includes("CREATE TABLE pictures") &&
    ["blog_thumbnail_alt","news_article_thumbnail_alt","essay_thumbnail","response_thumbnail","historiography_thumbnail"]
      .every((c) => t.migration.includes(c) && t.schema.includes(c)) &&
    t.guide.includes("Migration 062"));
  describe(`${GUIDE_PIC} row 8: pictures table and thumbnail columns in migration and schema`, () => {
    test("the scan finds the named files and the rule holds", () => {
      const t = textsPic();
      for (const [key, rel] of Object.entries(FILES_PIC)) {
        assert.ok(t[key].length > 0, `${rel}:1 is empty. Rule: ${GUIDE_PIC}, row 8: pictures table and thumbnail columns in migration and schema.`);
      }
      assert.ok(holdsPic(t),
        `${Object.values(FILES_PIC)[0]}:1 breaks the rule. Rule: ${GUIDE_PIC}, row 8: pictures table and thumbnail columns in migration and schema.`);
    });
    test("a broken copy is rejected", () => {
      const t = textsPic();
      for (const [key, from, to] of [["schema", "CREATE TABLE pictures", "CREATE TABLE picture_registry"]]) {
        assert.ok(t[key].includes(from),
          `${FILES_PIC[key]}:1 lacks "${from}", so the fail-proof cannot run. Rule: ${GUIDE_PIC}, row 8: pictures table and thumbnail columns in migration and schema.`);
        assert.ok(!holdsPic({ ...t, [key]: t[key].replaceAll(from, to) }),
          `The check accepted a broken ${FILES_PIC[key]}. Rule: ${GUIDE_PIC}, row 8: pictures table and thumbnail columns in migration and schema.`);
      }
    });
  });
}

// ── Row 10: one migration per number ────────────────────────────────────────
{
  const HOOK = ".githooks/pre-commit";
  const repeated = (files) => {
    const numbers = files.map((file) => path.basename(file).split("_")[0]);
    return [...new Set(numbers.filter((n, i) => n !== "008" && numbers.indexOf(n) !== i))];
  };

  describe(`${GUIDE} row 10: no two migrations share a number`, () => {
    test("the migrations on disk have different numbers", () => {
      assert.ok(migrations().length > 0, `The scan found no migrations. Rule: ${GUIDE}, row 10.`);
      assert.deepEqual(repeated(migrations()), [], `database/migrations/ repeats a number. Rule: ${GUIDE}, row 10.`);
    });
    test("the pre-commit hook checks the numbers and can run", () => {
      assert.ok(read(HOOK).includes('migrations_dir="database/migrations"'), `${HOOK}:1 lost its migration check. Rule: ${GUIDE}, row 10.`);
      assert.ok(statSync(path.join(REPO, HOOK)).mode & 0o100, `${HOOK}:1 is not executable, so Git skips it. Rule: ${GUIDE}, row 10.`);
    });
    test("a repeated number is rejected", () => {
      assert.deepEqual(repeated(["010_a.sql", "010_b.sql"]), ["010"]);
    });
  });
}

// ── Row 11: the migrations and schema.sql give the same structure ───────────
{
  const BASELINE_SCHEMA = "api/tests/fixtures/baseline-schema.sql";
  const MIGRATIONS = "database/migrations";
  // Every file on disk, so that a migration is checked before its first commit.
  const upgrades = () =>
    readdirSync(path.join(REPO, MIGRATIONS))
      .filter((file) => file.endsWith(".sql") && !/^00[15]_/.test(file))
      .sort()
      .map((file) => `${MIGRATIONS}/${file}`);

  // The sqlite3 CLI in deploy.sh leaves foreign keys off, and reads dot commands.
  function upgradedDb(extra = "") {
    const db = new Database(":memory:");
    db.pragma("foreign_keys = OFF");
    db.exec(read(BASELINE_SCHEMA));
    for (const file of upgrades()) {
      try {
        db.exec(read(file).replace(/^\..*$/gm, ""));
      } catch (error) {
        throw new Error(`${file} does not apply: ${error.message}. Rule: ${GUIDE}, row 11.`);
      }
    }
    db.exec(extra);
    return db;
  }

  /** The parts that differ between an upgraded database and a new one. */
  const drift = (upgraded) => schemaDrift(upgraded, createSchemaDb()).map((found) => found.part);

  describe(`${GUIDE} row 11: an upgraded database has the structure of a new one`, () => {
    test("the migrations and schema.sql agree, except for the known differences", () => {
      assert.ok(upgrades().length > 0, "No migration found.");
      assert.deepEqual(
        drift(upgradedDb()),
        KNOWN_DRIFT,
        `${SCHEMA} and ${MIGRATIONS}/ differ. Change both in the same commit (MIG-4). Rule: ${GUIDE}, row 11.`,
      );
    });

    test("a change that only one side holds is reported", () => {
      const only = (sql) => drift(upgradedDb(sql)).filter((part) => !KNOWN_DRIFT.includes(part));
      assert.deepEqual(only("ALTER TABLE maps ADD COLUMN invented TEXT"), ["maps column invented"]);
      assert.deepEqual(only("DROP INDEX idx_analytics_page"), ["index idx_analytics_page"]);
      assert.deepEqual(only("DROP TRIGGER evidence_updated_at"), ["trigger evidence_updated_at"]);
      assert.deepEqual(only("CREATE TABLE loose (n INTEGER CHECK (n IN (1, 2)))"), [
        "loose checks", "loose column n", "loose foreign keys", "loose unique keys", "table loose",
      ]);
    });
  });
}
