#!/usr/bin/env node
// check-manuscripts.js — audit and lint the manuscript registry.
//
// --audit reports: manuscript counts (published/draft, mentioned/never
// mentioned), manual list_key='manuscripts' rows, [id:N] tokens that
// resolve to nothing or to an identifier not linked to that item,
// duplicate normalised technical names, manuscripts missing a date,
// location or webpage, legacy external_url values the registry did not
// import as links, and stored duplicate keys that differ from the full
// normalisation. --check is the linter: it fails on unresolved or
// unlinked tokens, duplicate technical names and any published manual
// manuscripts row; missing fields are warnings only.
//
// Both modes only read. There is no conversion mode: the preflight count
// found no manual rows and no manuscript identifiers to convert.
//
// Run:  node api/scripts/check-manuscripts.js --audit
//       node api/scripts/check-manuscripts.js --check

const {
  BODY_SOURCES,
  normalizeTechnicalName,
} = require("../models/manuscripts.model");

const TOKEN = /\[id:(\d+)\]/g;
const LOCATION_FORMAT = /^\(.+\)$/;

function countMentions(db) {
  const mentions = new Map();
  for (const { table, column } of BODY_SOURCES) {
    const rows = db
      .prepare(`SELECT id, ${column} AS body FROM ${table} WHERE ${column} LIKE '%[id:%'`)
      .all();
    for (const row of rows) {
      for (const match of row.body.matchAll(TOKEN)) {
        const id = Number(match[1]);
        mentions.set(id, (mentions.get(id) ?? 0) + 1);
      }
    }
  }
  return mentions;
}

function tokenIssues(db, identifierIds) {
  const unresolved = [];
  const unlinked = [];
  for (const { table, column, junction, sourceColumn } of BODY_SOURCES) {
    const linked = new Set(
      db
        .prepare(`SELECT ${sourceColumn} AS source_id, identifier_id FROM ${junction}`)
        .all()
        .map((row) => `${row.source_id}:${row.identifier_id}`),
    );
    const rows = db
      .prepare(`SELECT id, ${column} AS body FROM ${table} WHERE ${column} LIKE '%[id:%'`)
      .all();
    for (const row of rows) {
      const seen = new Map();
      for (const match of row.body.matchAll(TOKEN)) {
        const id = Number(match[1]);
        seen.set(id, (seen.get(id) ?? 0) + 1);
      }
      for (const [identifierId, occurrences] of seen) {
        const issue = { source: table, item_id: row.id, identifier_id: identifierId, occurrences };
        if (!identifierIds.has(identifierId)) unresolved.push(issue);
        else if (!linked.has(`${row.id}:${identifierId}`)) unlinked.push(issue);
      }
    }
  }
  return { unresolved, unlinked };
}

function duplicateTechnicalNames(manuscripts) {
  const byKey = new Map();
  for (const manuscript of manuscripts) {
    const key = normalizeTechnicalName(manuscript.manuscript_number);
    if (key === null) continue;
    if (!byKey.has(key)) byKey.set(key, []);
    byKey.get(key).push(manuscript.id);
  }
  return [...byKey.entries()]
    .filter(([, ids]) => ids.length > 1)
    .map(([key, ids]) => ({ key, ids }));
}

function isBlank(value) {
  return value === null || value === undefined || String(value).trim() === "";
}

/**
 * Read the whole registry and report what the audit and linter need.
 * Selects only; the database is unchanged.
 *
 * @param {import('better-sqlite3').Database} db
 * @returns {object} The audit report.
 */
function auditManuscripts(db) {
  const manuscripts = db
    .prepare(
      `SELECT id, manuscript_number, manuscript_title, manuscript_location,
              manuscript_date_start_year, manuscript_number_key, external_url,
              published_draft
       FROM identifiers
       WHERE manuscript_number IS NOT NULL OR manuscript_title IS NOT NULL
       ORDER BY id`,
    )
    .all();
  const identifierIds = new Set(
    db.prepare("SELECT id FROM identifiers").all().map((row) => row.id),
  );
  const mentions = countMentions(db);
  const links = db
    .prepare("SELECT identifier_id, url FROM identifier_links")
    .all();
  const linkUrls = new Map();
  for (const link of links) {
    if (!linkUrls.has(link.identifier_id)) linkUrls.set(link.identifier_id, new Set());
    linkUrls.get(link.identifier_id).add(link.url);
  }

  const manualRows = db
    .prepare(
      `SELECT id, published_draft, in_holding_pen, item_type, evidence_id
       FROM resources WHERE list_key = 'manuscripts' ORDER BY id`,
    )
    .all();

  const published = manuscripts.filter((m) => m.published_draft === 1);
  const missing = (rows, test) => rows.filter(test).map((m) => m.id);

  return {
    manuscripts: {
      total: manuscripts.length,
      published: published.length,
      draft: manuscripts.length - published.length,
      mentioned: manuscripts.filter((m) => (mentions.get(m.id) ?? 0) > 0).length,
      neverMentioned: manuscripts.filter((m) => (mentions.get(m.id) ?? 0) === 0).length,
    },
    manualRows: {
      total: manualRows.length,
      published: manualRows.filter((r) => r.published_draft === 1).length,
      draft: manualRows.filter((r) => r.published_draft !== 1).length,
      subheadings: manualRows.filter((r) => r.item_type === "subheading").length,
      holdingPen: manualRows.filter((r) => r.in_holding_pen === 1).length,
      evidenceLinked: manualRows.filter((r) => r.evidence_id !== null).length,
      publishedIds: manualRows.filter((r) => r.published_draft === 1).map((r) => r.id),
    },
    tokens: tokenIssues(db, identifierIds),
    duplicates: duplicateTechnicalNames(manuscripts),
    missing: {
      date: missing(manuscripts, (m) => m.manuscript_date_start_year === null),
      location: missing(manuscripts, (m) => isBlank(m.manuscript_location)),
      webpage: missing(manuscripts, (m) => !linkUrls.has(m.id)),
    },
    missingPublished: {
      date: missing(published, (m) => m.manuscript_date_start_year === null),
      location: missing(published, (m) => isBlank(m.manuscript_location)),
      webpage: missing(published, (m) => !linkUrls.has(m.id)),
    },
    locationOutsideFormat: published
      .filter((m) => !isBlank(m.manuscript_location) && !LOCATION_FORMAT.test(m.manuscript_location.trim()))
      .map((m) => m.id),
    skippedExternalUrls: manuscripts
      .filter((m) => !isBlank(m.external_url))
      .filter((m) => !(linkUrls.get(m.id)?.has(m.external_url.trim()) ?? false))
      .map((m) => ({ id: m.id, external_url: m.external_url })),
    keyMismatches: manuscripts
      .filter((m) => normalizeTechnicalName(m.manuscript_number) !== (m.manuscript_number_key ?? null))
      .map((m) => m.id),
  };
}

/**
 * The linter verdict for a report: failures fail --check, warnings do not.
 *
 * @param {object} report - From auditManuscripts().
 * @returns {{ failures: string[], warnings: string[] }}
 */
function checkReport(report) {
  const failures = [];
  if (report.tokens.unresolved.length > 0) {
    failures.push(`${report.tokens.unresolved.length} unresolved [id:N] token(s)`);
  }
  if (report.tokens.unlinked.length > 0) {
    failures.push(`${report.tokens.unlinked.length} unlinked [id:N] token(s)`);
  }
  if (report.duplicates.length > 0) {
    failures.push(`${report.duplicates.length} duplicate technical name(s)`);
  }
  if (report.manualRows.published > 0) {
    failures.push(`${report.manualRows.published} published manual manuscripts row(s)`);
  }

  const warnings = [];
  for (const [field, ids] of Object.entries(report.missingPublished)) {
    if (ids.length > 0) warnings.push(`${ids.length} published manuscript(s) missing ${field}: ${ids.join(", ")}`);
  }
  if (report.locationOutsideFormat.length > 0) {
    warnings.push(
      `${report.locationOutsideFormat.length} published location(s) outside the (Thing, City, Country) format: ${report.locationOutsideFormat.join(", ")}`,
    );
  }
  if (report.keyMismatches.length > 0) {
    warnings.push(
      `${report.keyMismatches.length} stored technical-name key(s) differ from the normalisation: ${report.keyMismatches.join(", ")}`,
    );
  }
  return { failures, warnings };
}

function formatReport(report) {
  const m = report.manuscripts;
  const manual = report.manualRows;
  const lines = [
    `Manuscripts: ${m.total} (${m.published} published, ${m.draft} draft; ` +
      `${m.mentioned} mentioned, ${m.neverMentioned} never mentioned)`,
    `Manual manuscripts rows: ${manual.total} (${manual.published} published, ` +
      `${manual.draft} draft, ${manual.subheadings} subheading(s), ` +
      `${manual.holdingPen} in the holding pen, ${manual.evidenceLinked} evidence-linked)`,
    `Unresolved [id:N] tokens: ${report.tokens.unresolved.length}`,
    ...report.tokens.unresolved.map(
      (t) => `  ${t.source} ${t.item_id} cites missing identifier ${t.identifier_id} x${t.occurrences}`,
    ),
    `Unlinked [id:N] tokens: ${report.tokens.unlinked.length}`,
    ...report.tokens.unlinked.map(
      (t) => `  ${t.source} ${t.item_id} cites unlinked identifier ${t.identifier_id} x${t.occurrences}`,
    ),
    `Duplicate technical names: ${report.duplicates.length}`,
    ...report.duplicates.map((d) => `  "${d.key}" on manuscripts ${d.ids.join(", ")}`),
    `Missing date: ${report.missing.date.length}` +
      (report.missing.date.length ? ` (${report.missing.date.join(", ")})` : ""),
    `Missing location: ${report.missing.location.length}` +
      (report.missing.location.length ? ` (${report.missing.location.join(", ")})` : ""),
    `Missing webpage: ${report.missing.webpage.length}` +
      (report.missing.webpage.length ? ` (${report.missing.webpage.join(", ")})` : ""),
    `Legacy external_url not imported as a link: ${report.skippedExternalUrls.length}`,
    ...report.skippedExternalUrls.map((s) => `  manuscript ${s.id}: ${s.external_url}`),
    `Stored technical-name keys differing from the normalisation: ${report.keyMismatches.length}` +
      (report.keyMismatches.length ? ` (${report.keyMismatches.join(", ")})` : ""),
  ];
  return lines.join("\n");
}

/**
 * Run one mode against a database. Returns the exit code: 0 pass, 1 check
 * failures, 2 usage error. Never writes.
 */
function run(argv, db, log = console.log) {
  const modes = argv.filter((arg) => arg === "--audit" || arg === "--check");
  if (modes.length !== 1 || argv.length !== 1) {
    log("Usage: node api/scripts/check-manuscripts.js --audit | --check");
    return 2;
  }
  const report = auditManuscripts(db);
  log(formatReport(report));
  if (modes[0] === "--audit") return 0;

  const { failures, warnings } = checkReport(report);
  for (const warning of warnings) log(`Warning: ${warning}`);
  for (const failure of failures) log(`FAIL: ${failure}`);
  log(failures.length === 0 ? "Manuscript check passed." : "Manuscript check failed.");
  return failures.length === 0 ? 0 : 1;
}

function main() {
  // Opened the way backfill-evidence-images.js opens it; both modes only
  // run SELECTs, so the database is never written.
  const db = require("../config");
  process.exitCode = run(process.argv.slice(2), db);
}

if (require.main === module) {
  try {
    main();
  } catch (error) {
    console.error("check-manuscripts failed:", error);
    process.exit(1);
  }
}

module.exports = { auditManuscripts, checkReport, formatReport, run };
