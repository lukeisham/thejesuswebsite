// Migration 078 adds the commentary and scroll types and moves six records.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const { createTestDb } = require("./helpers/db");

// `.bail on` is a sqlite3 shell command, which db.exec does not read.
const SQL = fs
  .readFileSync(path.resolve(__dirname, "../../database/migrations/078_add_commentary_and_scroll_types.sql"), "utf8")
  .replace(/^\.bail on$/m, "");

// 078 copies the table with SELECT *, and deploy.sh applies it before any later
// migration, so it must meet identifiers without the columns added after it.
function createDbAsOf078() {
  const db = createTestDb();
  db.exec("ALTER TABLE identifiers DROP COLUMN mega_jordan_number");
  db.exec("ALTER TABLE identifiers DROP COLUMN eamena_number");
  db.exec("ALTER TABLE identifiers DROP COLUMN viaf_number");
  db.exec("ALTER TABLE identifiers DROP COLUMN chinese_historical_number");
  db.exec("ALTER TABLE identifiers DROP COLUMN trismegistos_number");
  db.exec("ALTER TABLE identifiers DROP COLUMN orcid_id");
  db.exec("ALTER TABLE identifiers DROP COLUMN wikidata_id");
  db.exec("ALTER TABLE identifiers DROP COLUMN trismegistos_person_number");
  db.exec("ALTER TABLE identifiers DROP COLUMN lgpn_id");
  db.exec("ALTER TABLE identifiers DROP COLUMN pir_reference");
  db.exec("ALTER TABLE identifiers DROP COLUMN doi");
  db.exec("ALTER TABLE identifiers DROP COLUMN edh_id");
  db.exec("ALTER TABLE identifiers DROP COLUMN edcs_id");
  db.exec("ALTER TABLE identifiers DROP COLUMN phi_number");
  db.exec("ALTER TABLE identifiers DROP COLUMN edr_id");
  db.exec("ALTER TABLE identifiers DROP COLUMN edb_number");
  db.exec("ALTER TABLE identifiers DROP COLUMN cil_reference");
  db.exec("ALTER TABLE identifiers DROP COLUMN ig_reference");
  db.exec("ALTER TABLE identifiers DROP COLUMN seg_reference");
  db.exec("ALTER TABLE identifiers DROP COLUMN ae_reference");
  db.exec("ALTER TABLE identifiers DROP COLUMN ldab_number");
  db.exec("ALTER TABLE identifiers DROP COLUMN hgv_number");
  db.exec("ALTER TABLE identifiers DROP COLUMN ddbdp_id");
  db.exec("ALTER TABLE identifiers DROP COLUMN rpc_number");
  db.exec("ALTER TABLE identifiers DROP COLUMN ric_reference");
  db.exec("ALTER TABLE identifiers DROP COLUMN diktyon_id");
  db.exec("ALTER TABLE identifiers DROP COLUMN manuscript_csntm_id");
  db.exec("ALTER TABLE identifiers DROP COLUMN manuscript_dss_id");
  db.exec("DROP INDEX idx_identifiers_manuscript_ga_number");
  db.exec("ALTER TABLE identifiers DROP COLUMN manuscript_ga_number");
  // The schema seeds rows for the map labels, which a database of that time lacks.
  db.exec("DELETE FROM identifiers");
  db.exec("DELETE FROM sqlite_sequence WHERE name = 'identifiers'");
  return db;
}

test("the named records move, the rest and their links stay, twice over", () => {
  const db = createDbAsOf078();
  const add = db.prepare("INSERT INTO identifiers (manuscript_number, manuscript_type) VALUES (?, ?)");
  for (const number of ["1QpHab", "Mur 88", "4Q11"]) add.run(number, "dead-sea-scroll");
  add.run("4Q252", "codex");
  db.exec("INSERT INTO identifier_links (identifier_id, label, url) VALUES (1, 'Invented', 'https://example.org/a')");
  db.exec(SQL);
  db.exec(SQL);
  const types = db.prepare("SELECT manuscript_type FROM identifiers ORDER BY id").pluck().all();
  assert.deepEqual(types, ["commentary", "scroll", "dead-sea-scroll", "codex"]);
  assert.equal(db.prepare("SELECT count(*) FROM identifier_links").pluck().get(), 1);
});

test("a column that the copy would lose stops the migration", () => {
  const db = createDbAsOf078();
  db.exec("ALTER TABLE identifiers ADD COLUMN extra TEXT");
  db.exec("INSERT INTO identifiers (manuscript_number) VALUES ('Invented 1')");
  assert.throws(() => db.exec(SQL), /datatype mismatch/);
});
