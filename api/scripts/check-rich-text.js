#!/usr/bin/env node
// check-rich-text.js — audit and lint every stored rich-text document.
//
// --audit reports, per record type and field: row, non-empty and
// character counts. --check is the linter: it fails on a non-empty body
// that does not validate as a document through
// api/lib/rich-text-document.js, on a citation or identifier node whose
// row is missing or not linked to the item, and on a plain-text shadow
// (what search and excerpts read) that differs from its document. Both
// modes only read; the database is opened read-only. Figure validity
// itself belongs to api/scripts/check-pictures.js.
//
// Run:  node api/scripts/check-rich-text.js --audit [--db <path>]
//       node api/scripts/check-rich-text.js --check [--db <path>]

const path = require("path");
const {
  validateDocument,
  plainText,
  findBrokenAtomics,
} = require("../lib/rich-text-document");

// One entry per record type whose body fields hold documents. Junction
// names come from database/schema.sql; a citation node resolves only
// against rows linked to the same item, so the audit checks the same
// junctions the renderer resolves against.
const SOURCES = [
  {
    type: "essay",
    table: "context_essays",
    fields: ["essay_content"],
    mlaJunction: "context_essay_mla_sources",
    mlaColumn: "context_essay_id",
    idJunction: "context_essay_identifiers",
    idColumn: "context_essay_id",
  },
  {
    type: "response",
    table: "responses",
    fields: ["response_content"],
    mlaJunction: "response_mla_sources",
    mlaColumn: "response_id",
    idJunction: "response_identifiers",
    idColumn: "response_id",
  },
  {
    type: "historiography",
    table: "historiography",
    fields: ["essay_content"],
    mlaJunction: "historiography_mla_sources",
    mlaColumn: "historiography_id",
    idJunction: "historiography_identifiers",
    idColumn: "historiography_id",
  },
  {
    type: "blog",
    table: "blog_posts",
    fields: ["blog_content"],
    mlaJunction: "blog_post_mla_sources",
    mlaColumn: "blog_post_id",
    idJunction: "blog_post_identifiers",
    idColumn: "blog_post_id",
  },
  {
    type: "challenge",
    table: "challenges",
    fields: ["challenge_body", "challenge_summary"],
    mlaJunction: "challenge_mla_sources",
    mlaColumn: "challenge_id",
    idJunction: "challenge_identifiers",
    idColumn: "challenge_id",
  },
  {
    type: "witness",
    table: "witnesses",
    fields: ["description"],
    mlaJunction: "witness_mla_sources",
    mlaColumn: "witness_id",
    idJunction: "witness_identifiers",
    idColumn: "witness_id",
  },
  {
    type: "apologetic",
    table: "apologetics",
    fields: ["description"],
    mlaJunction: "apologetic_mla_sources",
    mlaColumn: "apologetic_id",
    idJunction: "apologetic_identifiers",
    idColumn: "apologetic_id",
  },
  {
    type: "world event",
    table: "world_events",
    fields: ["description"],
    mlaJunction: "world_event_mla_sources",
    mlaColumn: "world_event_id",
    idJunction: "world_event_identifiers",
    idColumn: "world_event_id",
  },
  {
    type: "evidence",
    table: "evidence",
    fields: ["description"],
    mlaJunction: "evidence_mla_sources",
    mlaColumn: "evidence_id",
    idJunction: "evidence_identifiers",
    idColumn: "evidence_id",
  },
];

function linkedPairs(db, junction, column, targetColumn) {
  return new Set(
    db
      .prepare(`SELECT ${column} AS source_id, ${targetColumn} AS target_id FROM ${junction}`)
      .all()
      .map((row) => `${row.source_id}:${row.target_id}`),
  );
}

/**
 * Read every body as a document. A save allows a cited source to be
 * detached and nothing re-derives the shadow afterwards, so neither
 * fault shows until it is looked for here. A null or blank body holds
 * no document and is not invalid, but its shadow must still be blank:
 * search reads the shadow, so words there would surface from a body
 * that no longer holds them.
 *
 * @param {import('better-sqlite3').Database} db
 * @returns {{checked: number, invalid: object[], broken: object[], staleShadows: object[]}}
 */
function auditDocuments(db) {
  const result = { checked: 0, invalid: [], broken: [], staleShadows: [] };
  for (const source of SOURCES) {
    const mlaLinked = linkedPairs(db, source.mlaJunction, source.mlaColumn, "mla_source_id");
    const idLinked = linkedPairs(db, source.idJunction, source.idColumn, "identifier_id");
    const linkedTo = (pairs, itemId) => ({
      has: (targetId) => pairs.has(`${itemId}:${targetId}`),
    });
    for (const field of source.fields) {
      const rows = db
        .prepare(
          `SELECT id, ${field} AS body, ${field}_plain AS plain FROM ${source.table} ORDER BY id`,
        )
        .all();
      for (const row of rows) {
        const where = { source: source.type, field, item_id: row.id };
        if (typeof row.body !== "string" || row.body.trim() === "") {
          if ((row.plain ?? "") !== "") result.staleShadows.push(where);
          continue;
        }
        result.checked++;
        const validated = validateDocument(row.body, field);
        if (!validated.ok) {
          result.invalid.push({ ...where, path: validated.path, reason: validated.reason });
          continue;
        }
        const linked = {
          mlaIds: linkedTo(mlaLinked, row.id),
          identifierIds: linkedTo(idLinked, row.id),
        };
        for (const atomic of findBrokenAtomics(validated.document, linked, field)) {
          result.broken.push({ ...where, path: atomic.path, type: atomic.type, id: atomic.id });
        }
        if ((row.plain ?? "") !== plainText(validated.document, field)) {
          result.staleShadows.push(where);
        }
      }
    }
  }
  return result;
}

/**
 * Read every in-scope body field and report what the audit and linter
 * need. Selects only; the database is unchanged.
 *
 * @param {import('better-sqlite3').Database} db
 * @returns {object} The audit report.
 */
function auditRichText(db) {
  const fields = [];
  for (const source of SOURCES) {
    for (const field of source.fields) {
      const rows = db.prepare(`SELECT ${field} AS body FROM ${source.table}`).all();
      let nonEmpty = 0;
      let characters = 0;
      for (const row of rows) {
        const body = typeof row.body === "string" ? row.body : "";
        if (body.trim() !== "") nonEmpty++;
        characters += body.length;
      }
      fields.push({
        type: source.type,
        table: source.table,
        field,
        rows: rows.length,
        nonEmpty,
        characters,
      });
    }
  }
  return { fields, documents: auditDocuments(db) };
}

/**
 * The linter verdict for a report: failures fail --check, warnings do
 * not. Every failure is a body a reader cannot render as stored, a
 * reference that resolves to nothing, or a shadow search would read
 * instead of the document's own words.
 *
 * @param {object} report - From auditRichText().
 * @returns {{ failures: string[], warnings: string[] }}
 */
function checkReport(report) {
  const failures = [];
  const fail = (count, label) => {
    if (count > 0) failures.push(`${count} ${label}`);
  };
  fail(report.documents.invalid.length, "document body(ies) that do not validate");
  fail(report.documents.broken.length, "citation or identifier node(s) with a missing or unlinked row");
  fail(report.documents.staleShadows.length, "plain-text shadow(s) that differ from their document");
  return { failures, warnings: [] };
}

function formatReport(report) {
  const lines = [];
  for (const f of report.fields) {
    lines.push(
      `${f.type} ${f.table}.${f.field}: ${f.rows} row(s), ${f.nonEmpty} non-empty, ` +
        `${f.characters} character(s)`,
    );
  }
  const { checked, invalid, broken, staleShadows } = report.documents;
  lines.push(
    `Documents: ${checked} checked, ${invalid.length} invalid, ` +
      `${broken.length} broken reference(s), ${staleShadows.length} stale shadow(s)`,
  );
  for (const d of invalid) {
    lines.push(`  ${d.source} ${d.item_id} ${d.field} invalid at ${d.path || "(root)"}: ${d.reason}`);
  }
  for (const d of broken) {
    lines.push(`  ${d.source} ${d.item_id} ${d.field} ${d.path} cites ${d.type} ${d.id}`);
  }
  for (const d of staleShadows) {
    lines.push(`  ${d.source} ${d.item_id} ${d.field} shadow differs`);
  }
  return lines.join("\n");
}

/**
 * Parse the command line: one mode, optionally one --db path.
 *
 * @param {string[]} argv
 * @returns {{ mode: string, dbPath: (string|null) } | null} Null on a usage error.
 */
function parseArgs(argv) {
  let mode = null;
  let dbPath = null;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--audit" || argv[i] === "--check") {
      if (mode) return null;
      mode = argv[i];
    } else if (argv[i] === "--db" && i + 1 < argv.length && !dbPath) {
      dbPath = argv[++i];
    } else {
      return null;
    }
  }
  return mode ? { mode, dbPath } : null;
}

/**
 * Run one mode against a database. Returns the exit code: 0 pass, 1 check
 * failures, 2 usage error. Never writes.
 */
function run(argv, db, log = console.log) {
  const parsed = parseArgs(argv);
  if (!parsed) {
    log("Usage: node api/scripts/check-rich-text.js --audit | --check [--db <path>]");
    return 2;
  }
  const report = auditRichText(db);
  log(formatReport(report));
  if (parsed.mode === "--audit") return 0;

  const { failures, warnings } = checkReport(report);
  for (const warning of warnings) log(`Warning: ${warning}`);
  for (const failure of failures) log(`FAIL: ${failure}`);
  log(failures.length === 0 ? "Rich-text check passed." : "Rich-text check failed.");
  return failures.length === 0 ? 0 : 1;
}

function main() {
  const parsed = parseArgs(process.argv.slice(2));
  if (!parsed) {
    console.log("Usage: node api/scripts/check-rich-text.js --audit | --check [--db <path>]");
    process.exitCode = 2;
    return;
  }
  const Database = require("better-sqlite3");
  const dbPath =
    parsed.dbPath ||
    (process.env.DB_PATH && process.env.DB_PATH !== ":memory:"
      ? process.env.DB_PATH
      : path.join(__dirname, "..", "..", "database", "thejesuswebsite.db"));
  // Read-only at the connection, not just by convention: an audit of a
  // production copy must be unable to write even if a query is wrong.
  const db = new Database(dbPath, { readonly: true, fileMustExist: true });
  try {
    process.exitCode = run(process.argv.slice(2), db);
  } finally {
    db.close();
  }
}

if (require.main === module) {
  try {
    main();
  } catch (error) {
    console.error("check-rich-text failed:", error);
    process.exit(1);
  }
}

module.exports = { SOURCES, auditRichText, auditDocuments, checkReport, formatReport, parseArgs, run };
