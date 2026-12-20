#!/usr/bin/env node
// seed-manuscripts-dev.js — invented manuscripts for local development, so
// the chronological list, its batch loading and a mention link can be
// checked in a browser. Local only: it refuses a production database or
// production environment markers before writing anything, and every record
// it makes is invented.
//
// Run:  node api/scripts/seed-manuscripts-dev.js

const { normalizeTechnicalName } = require("../models/manuscripts.model");

const SEED_COUNT = 36;
const EVIDENCE_SLUG = "invented-manuscript-mention";

/**
 * Refuse to seed anywhere that looks like production: NODE_ENV, a
 * database path under the live site root, or a path naming production.
 *
 * @param {import('better-sqlite3').Database} db
 * @param {object} [options]
 * @param {object} [options.env] - Environment to check, process.env by default.
 * @param {string} [options.dbPath] - Path to check instead of the open file.
 */
function assertNotProduction(db, { env = process.env, dbPath } = {}) {
  if (env.NODE_ENV === "production") {
    throw new Error("seed-manuscripts-dev refuses to run with NODE_ENV=production");
  }
  const openFile = db.prepare("PRAGMA database_list").all().find((row) => row.name === "main")?.file;
  const pathToCheck = dbPath ?? env.DB_PATH ?? openFile ?? "";
  if (pathToCheck.includes("/var/www/") || /production/i.test(pathToCheck)) {
    throw new Error(`seed-manuscripts-dev refuses to seed ${pathToCheck}`);
  }
}

// One invented manuscript. Dates walk from BC ranges through AD single
// years; every sixth is undated, and the last two stay drafts, so the
// public list still crosses a 30-item batch.
function seedManuscript(index) {
  const n = index + 1;
  const undated = n % 6 === 0;
  const startYear = undated ? null : -200 + index * 25 === 0 ? 1 : -200 + index * 25;
  const range = !undated && n % 3 === 0;
  return {
    common_name: `Invented Codex ${String(n).padStart(2, "0")}`,
    technical_name: `DEV-MS-${String(n).padStart(2, "0")}`,
    location: `(Invented Library, Example City, Example Country)`,
    date_display: undated
      ? null
      : range
        ? `c. ${Math.abs(startYear)}–${Math.abs(startYear + 40)} ${startYear < 0 ? "BC" : "AD"}`
        : `c. ${Math.abs(startYear)} ${startYear < 0 ? "BC" : "AD"}`,
    date_start_year: startYear,
    date_end_year: range ? startYear + 40 : null,
    description: "Invented manuscript for local development.",
    published_draft: n > SEED_COUNT - 2 ? 0 : 1,
    url: `https://example.com/dev-ms-${String(n).padStart(2, "0")}`,
  };
}

/**
 * Seed the invented manuscripts and one evidence item citing the first.
 * Idempotent: a manuscript whose technical name already exists is left
 * alone, so a second run adds nothing.
 *
 * @param {import('better-sqlite3').Database} db
 * @param {object} [options] - Passed to assertNotProduction.
 * @returns {{ created: number, existing: number, evidenceId: number }}
 */
function seedManuscriptsDev(db, options = {}) {
  assertNotProduction(db, options);

  const findByKey = db.prepare(
    "SELECT id FROM identifiers WHERE manuscript_number_key = ?",
  );
  const insertManuscript = db.prepare(
    `INSERT INTO identifiers
       (manuscript_title, manuscript_number, manuscript_location,
        manuscript_date_display, manuscript_date_start_year,
        manuscript_date_end_year, manuscript_description,
        manuscript_number_key, published_draft)
     VALUES (@common_name, @technical_name, @location, @date_display,
             @date_start_year, @date_end_year, @description, @key,
             @published_draft)`,
  );
  const insertLink = db.prepare(
    `INSERT OR IGNORE INTO identifier_links (identifier_id, label, url, sort_order)
     VALUES (?, 'Webpage', ?, 0)`,
  );

  let created = 0;
  let existing = 0;
  let firstId = null;

  const evidenceId = db.transaction(() => {
    for (let index = 0; index < SEED_COUNT; index += 1) {
      const seed = seedManuscript(index);
      const key = normalizeTechnicalName(seed.technical_name);
      const found = findByKey.get(key);
      if (found) {
        existing += 1;
        firstId ??= found.id;
        continue;
      }
      const result = insertManuscript.run({ ...seed, key });
      insertLink.run(result.lastInsertRowid, seed.url);
      created += 1;
      firstId ??= result.lastInsertRowid;
    }

    let evidence = db
      .prepare("SELECT id FROM evidence WHERE slug = ?")
      .get(EVIDENCE_SLUG);
    if (!evidence) {
      const result = db
        .prepare(
          `INSERT INTO evidence (title, slug, description, published_draft)
           VALUES ('Invented manuscript mention', ?, ?, 1)`,
        )
        .run(EVIDENCE_SLUG, `An invented citation of [id:${firstId}].`);
      evidence = { id: result.lastInsertRowid };
    }
    db.prepare(
      `INSERT OR IGNORE INTO evidence_identifiers (evidence_id, identifier_id, citation_order)
       VALUES (?, ?, 0)`,
    ).run(evidence.id, firstId);

    return evidence.id;
  })();

  return { created, existing, evidenceId };
}

function main() {
  const db = require("../config");
  const { created, existing } = seedManuscriptsDev(db);
  console.log(`Seeded ${created} invented manuscript(s); ${existing} already present.`);
}

if (require.main === module) {
  try {
    main();
  } catch (error) {
    console.error("seed-manuscripts-dev failed:", error.message);
    process.exit(1);
  }
}

module.exports = { seedManuscriptsDev, assertNotProduction, SEED_COUNT };
