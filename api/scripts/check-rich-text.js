#!/usr/bin/env node
// check-rich-text.js — audit and lint every body field that carries
// markdown or inline markers, so a format conversion can be planned from
// counts rather than guesses.
//
// --audit reports, per record type and field: row, non-empty and
// character counts, and how often each markdown construct and marker is
// actually used. --check is the linter: it fails on constructs a
// converter cannot carry across without guessing (hash lines the
// renderer does not recognise, raw HTML typed as text, stray shortcodes,
// markers inside headings, lists and tables, and marker ids that resolve
// to nothing, are not linked to the item, or point past its footnote
// list). Both modes only read; the database is opened read-only.
//
// The markdown scan cannot see inside a stored document, so every body
// whose format marker is "document" is also read through
// api/lib/rich-text-document.js. --check fails on one that does not
// validate, cites a missing or unlinked source or identifier, or whose
// plain-text shadow (what search and excerpts read) differs from it.
//
// The construct definitions mirror frontend/assets/js/utils/markdown.js,
// content-markers.js, figure-shortcodes.js and video-embed.js, because
// those files decide what the stored text means today. Figure validity
// itself belongs to the picture checker; this script only counts figure
// references in whichever form is stored (shortcode, extended shortcode
// with alt/credit, or a JSON figure node carrying pictureId).
//
// When rich_text_originals exists, the retained pre-conversion bodies
// are verified against their stored SHA-256 hashes, so a retained
// original that no longer matches what conversion read fails --check.
//
// Run:  node api/scripts/check-rich-text.js --audit [--db <path>]
//       node api/scripts/check-rich-text.js --check [--db <path>]

const crypto = require("crypto");
const path = require("path");
const {
  validateDocument,
  plainText,
  findBrokenAtomics,
} = require("../lib/rich-text-document");

// One entry per record type whose body fields are in scope. Junction and
// child-table names come from database/schema.sql; a marker resolves only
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
    footnoteTable: "essay_footnotes",
    footnoteColumn: "context_essay_id",
    headingsColumn: "essay_headings",
    breakoutTable: "essay_breakouts",
    breakoutColumn: "context_essay_id",
  },
  {
    type: "response",
    table: "responses",
    fields: ["response_content"],
    mlaJunction: "response_mla_sources",
    mlaColumn: "response_id",
    idJunction: "response_identifiers",
    idColumn: "response_id",
    footnoteTable: "response_footnotes",
    footnoteColumn: "response_id",
    headingsColumn: "response_headings",
    breakoutTable: "response_breakouts",
    breakoutColumn: "response_id",
  },
  {
    type: "historiography",
    table: "historiography",
    fields: ["essay_content"],
    mlaJunction: "historiography_mla_sources",
    mlaColumn: "historiography_id",
    idJunction: "historiography_identifiers",
    idColumn: "historiography_id",
    footnoteTable: "historiography_footnotes",
    footnoteColumn: "historiography_id",
    headingsColumn: "essay_headings",
    breakoutTable: "historiography_breakouts",
    breakoutColumn: "historiography_id",
  },
  {
    type: "blog",
    table: "blog_posts",
    fields: ["blog_content"],
    mlaJunction: "blog_post_mla_sources",
    mlaColumn: "blog_post_id",
    idJunction: "blog_post_identifiers",
    idColumn: "blog_post_id",
    footnoteTable: null,
    footnoteColumn: null,
    headingsColumn: null,
    breakoutTable: "blog_breakouts",
    breakoutColumn: "blog_post_id",
  },
  {
    type: "challenge",
    table: "challenges",
    fields: ["challenge_body", "challenge_summary"],
    mlaJunction: "challenge_mla_sources",
    mlaColumn: "challenge_id",
    idJunction: "challenge_identifiers",
    idColumn: "challenge_id",
    footnoteTable: null,
    footnoteColumn: null,
    headingsColumn: null,
    breakoutTable: null,
    breakoutColumn: null,
  },
  {
    type: "evidence",
    table: "evidence",
    fields: ["description"],
    mlaJunction: "evidence_mla_sources",
    mlaColumn: "evidence_id",
    idJunction: "evidence_identifiers",
    idColumn: "evidence_id",
    footnoteTable: null,
    footnoteColumn: null,
    headingsColumn: null,
    breakoutTable: null,
    breakoutColumn: null,
  },
];

const INLINE_MARKER = /\[(mla|id|fn):(\d+)\]/g;
const ANY_MARKER =
  /\[(?:mla|id|fn):\d+\]|\[figure\s[^\]]*\]|\[video\s[^\]]*\]|\[\/?pullquote\]/g;
const FIGURE_TAG = /\[figure\s[^\]]*\]/g;
const VIDEO_TAG = /\[video id="[A-Za-z0-9_-]{11}" title="[^"]+"\]|\[video\s[^\]]*\]/g;
const VALID_VIDEO = /^\[video id="[A-Za-z0-9_-]{11}" title="[^"]+"\]$/;
const RAW_HTML = /<\/?[A-Za-z][^>\n]*>/g;

function emptyCounts() {
  return {
    headings1: 0,
    headings2: 0,
    headings3: 0,
    hashLines: 0,
    unorderedLists: 0,
    unorderedListItems: 0,
    orderedLists: 0,
    orderedListItems: 0,
    blockquotes: 0,
    blockquoteLines: 0,
    tables: 0,
    tableBodyRows: 0,
    tableAlignLeft: 0,
    tableAlignCenter: 0,
    tableAlignRight: 0,
    tableWidths: 0,
    tableColspans: 0,
    tableRowspans: 0,
    tableContinueCells: 0,
    bold: 0,
    italic: 0,
    highlight: 0,
    forcedBreaks: 0,
    figures: 0,
    figuresExtended: 0,
    figuresJson: 0,
    pictureIds: 0,
    pullquotes: 0,
    videos: 0,
    mlaMarkers: 0,
    idMarkers: 0,
    fnMarkers: 0,
    markersInHeadings: 0,
    markersInLists: 0,
    markersInTables: 0,
    markersInBlockquotes: 0,
    rawHtml: 0,
    strayShortcodes: 0,
  };
}

function countMatches(text, pattern) {
  return [...text.matchAll(pattern)].length;
}

function isTableLine(line) {
  return line.startsWith("|") && line.endsWith("|") && countMatches(line, /\|/g) >= 2;
}

function isSeparatorLine(line) {
  return line.startsWith("|") && /^\|[\s\-:|{}.\w]+\|$/.test(line);
}

/**
 * Count every construct and marker in one stored body. Line-based, so a
 * line the renderer cannot classify is counted and stepped over, never
 * looped on.
 *
 * @param {string} text - Stored body text.
 * @returns {object} Construct counts; see emptyCounts() for the keys.
 */
function countBody(text) {
  const counts = emptyCounts();
  if (typeof text !== "string" || text === "") return counts;

  // A converted body stores a JSON document; its figure nodes are counted
  // here so the audit reads both storages during a transition.
  counts.figuresJson = countMatches(text, /"type"\s*:\s*"figure"/g);
  counts.pictureIds = countMatches(text, /"pictureId"\s*:\s*\d+/g);

  const lines = text.split("\n");
  let inUnordered = false;
  let inOrdered = false;
  let inBlockquote = false;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    const markers = countMatches(line, ANY_MARKER);

    if (isTableLine(line) && i + 1 < lines.length && isSeparatorLine(lines[i + 1].trim())) {
      counts.tables++;
      counts.markersInTables += markers;
      const headerCells = line.split("|").slice(1, -1);
      const separatorCells = lines[i + 1].trim().split("|").slice(1, -1);
      for (const cell of separatorCells) {
        const trimmed = cell.trim();
        if (/\{w:\d+(?:\.\d+)?\}/.test(trimmed)) counts.tableWidths++;
        const bare = trimmed.replace(/\{w:[^}]*\}/, "").trim();
        if (bare.startsWith(":") && bare.endsWith(":")) counts.tableAlignCenter++;
        else if (bare.endsWith(":")) counts.tableAlignRight++;
        else counts.tableAlignLeft++;
      }
      const countSpans = (cells) => {
        for (const cell of cells) {
          if (cell.trim() === "{continue}") counts.tableContinueCells++;
          if (/\{colspan:[2-9]\d*\}/.test(cell)) counts.tableColspans++;
          if (/\{rowspan:[2-9]\d*\}/.test(cell)) counts.tableRowspans++;
        }
      };
      countSpans(headerCells);
      i++; // separator row
      while (i + 1 < lines.length && isTableLine(lines[i + 1].trim())) {
        i++;
        counts.tableBodyRows++;
        counts.markersInTables += countMatches(lines[i].trim(), ANY_MARKER);
        countSpans(lines[i].trim().split("|").slice(1, -1));
      }
      inUnordered = inOrdered = inBlockquote = false;
      continue;
    }

    if (/^### /.test(line)) {
      counts.headings3++;
      counts.markersInHeadings += markers;
    } else if (/^## /.test(line)) {
      counts.headings2++;
      counts.markersInHeadings += markers;
    } else if (/^# /.test(line)) {
      counts.headings1++;
      counts.markersInHeadings += markers;
    } else if (line.startsWith("#")) {
      // #### and #x lines: no heading rule matches them, so they are the
      // unconvertible case a converter must be told about.
      counts.hashLines++;
      counts.markersInHeadings += markers;
    } else if (/^[-*]\s/.test(line)) {
      counts.unorderedListItems++;
      if (!inUnordered) counts.unorderedLists++;
      counts.markersInLists += markers;
      inUnordered = true;
      inOrdered = inBlockquote = false;
      continue;
    } else if (/^\d+\.\s/.test(line)) {
      counts.orderedListItems++;
      if (!inOrdered) counts.orderedLists++;
      counts.markersInLists += markers;
      inOrdered = true;
      inUnordered = inBlockquote = false;
      continue;
    } else if (/^>/.test(line)) {
      counts.blockquoteLines++;
      if (!inBlockquote) counts.blockquotes++;
      counts.markersInBlockquotes += markers;
      inBlockquote = true;
      inUnordered = inOrdered = false;
      continue;
    }
    inUnordered = inOrdered = inBlockquote = false;
  }

  // Figure and video attributes are not prose, so their text never counts
  // as bold, italic, highlight or raw HTML.
  const prose = text.replace(FIGURE_TAG, "").replace(VIDEO_TAG, "");

  counts.bold = countMatches(prose, /\*\*(.+?)\*\*/g);
  const withoutBold = prose.replace(/\*\*(.+?)\*\*/g, "$1");
  counts.italic = countMatches(withoutBold, /(?<!\*)\*(?!\*)(.+?)(?<!\*)\*(?!\*)/g);
  counts.highlight = countMatches(prose, /`(.+?)`/g);
  counts.forcedBreaks = countMatches(prose, /\\\\/g);
  counts.rawHtml = countMatches(prose, RAW_HTML);

  for (const match of text.matchAll(FIGURE_TAG)) {
    if (/\[figure\s+src="[^"]*"/.test(match[0])) {
      counts.figures++;
      if (/\s(?:alt|credit)="/.test(match[0])) counts.figuresExtended++;
    } else {
      counts.strayShortcodes++;
    }
  }
  for (const match of text.matchAll(VIDEO_TAG)) {
    if (VALID_VIDEO.test(match[0])) counts.videos++;
    else counts.strayShortcodes++;
  }
  const pullquoteOpens = countMatches(text, /\[pullquote\]/g);
  const pullquotePairs = countMatches(text, /\[pullquote\][\s\S]*?\[\/pullquote\]/g);
  counts.pullquotes = pullquotePairs;
  counts.strayShortcodes +=
    pullquoteOpens - pullquotePairs +
    (countMatches(text, /\[\/pullquote\]/g) - pullquotePairs);

  for (const match of text.matchAll(INLINE_MARKER)) {
    if (match[1] === "mla") counts.mlaMarkers++;
    else if (match[1] === "id") counts.idMarkers++;
    else counts.fnMarkers++;
  }
  // A known marker name in a shape no grammar accepts renders as literal
  // text today and has no document node to convert to.
  counts.strayShortcodes += countMatches(
    text,
    /\[(?:mla|id|fn):(?!\d+\])[^\]]*\]|\[(?:figure|video)\]/g,
  );

  return counts;
}

function addCounts(target, counts) {
  for (const [key, value] of Object.entries(counts)) target[key] += value;
}

function linkedPairs(db, junction, column, targetColumn) {
  return new Set(
    db
      .prepare(`SELECT ${column} AS source_id, ${targetColumn} AS target_id FROM ${junction}`)
      .all()
      .map((row) => `${row.source_id}:${row.target_id}`),
  );
}

function childSummary(db, source, table, column, textColumn) {
  if (!table) return null;
  const row = db
    .prepare(
      `SELECT COUNT(*) AS rows, COUNT(DISTINCT ${column}) AS parents,
              SUM(CASE WHEN ${textColumn} IS NOT NULL AND trim(${textColumn}) <> ''
                       THEN 1 ELSE 0 END) AS non_empty,
              COALESCE(SUM(length(${textColumn})), 0) AS characters
       FROM ${table}`,
    )
    .get();
  return {
    type: source.type,
    table,
    rows: row.rows,
    parents: row.parents,
    nonEmpty: row.non_empty ?? 0,
    characters: row.characters,
  };
}

/**
 * Read every document body as a document. A save allows a cited source to
 * be detached and nothing re-derives the shadow afterwards, so neither
 * fault shows until it is looked for here.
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
          `SELECT id, ${field} AS body, ${field}_plain AS plain FROM ${source.table}
           WHERE ${field}_format = 'document' ORDER BY id`,
        )
        .all();
      for (const row of rows) {
        result.checked++;
        const where = { source: source.type, field, item_id: row.id };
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
  const mlaIds = new Set(db.prepare("SELECT id FROM mla_sources").all().map((r) => r.id));
  const identifierIds = new Set(db.prepare("SELECT id FROM identifiers").all().map((r) => r.id));

  const fields = [];
  const totals = emptyCounts();
  const markerIssues = {
    unknownMla: [],
    unlinkedMla: [],
    unknownId: [],
    unlinkedId: [],
    unknownFn: [],
  };
  const breakouts = [];
  const headingsColumns = [];
  const footnotes = [];

  for (const source of SOURCES) {
    const mlaLinked = linkedPairs(db, source.mlaJunction, source.mlaColumn, "mla_source_id");
    const idLinked = linkedPairs(db, source.idJunction, source.idColumn, "identifier_id");
    const footnoteCounts = new Map();
    if (source.footnoteTable) {
      for (const row of db
        .prepare(
          `SELECT ${source.footnoteColumn} AS source_id, COUNT(*) AS notes
           FROM ${source.footnoteTable} GROUP BY ${source.footnoteColumn}`,
        )
        .all()) {
        footnoteCounts.set(row.source_id, row.notes);
      }
    }

    for (const field of source.fields) {
      const rows = db.prepare(`SELECT id, ${field} AS body FROM ${source.table} ORDER BY id`).all();
      const constructs = emptyCounts();
      let nonEmpty = 0;
      let characters = 0;

      for (const row of rows) {
        const body = typeof row.body === "string" ? row.body : "";
        if (body.trim() !== "") nonEmpty++;
        characters += body.length;
        addCounts(constructs, countBody(body));

        const seen = new Map();
        for (const match of body.matchAll(INLINE_MARKER)) {
          const key = `${match[1]}:${match[2]}`;
          seen.set(key, (seen.get(key) ?? 0) + 1);
        }
        for (const [key, occurrences] of seen) {
          const [kind, num] = key.split(":");
          const n = Number(num);
          const issue = { source: source.type, field, item_id: row.id, marker: key, occurrences };
          if (kind === "mla") {
            if (!mlaIds.has(n)) markerIssues.unknownMla.push(issue);
            else if (!mlaLinked.has(`${row.id}:${n}`)) markerIssues.unlinkedMla.push(issue);
          } else if (kind === "id") {
            if (!identifierIds.has(n)) markerIssues.unknownId.push(issue);
            else if (!idLinked.has(`${row.id}:${n}`)) markerIssues.unlinkedId.push(issue);
          } else if (n < 1 || n > (footnoteCounts.get(row.id) ?? 0)) {
            markerIssues.unknownFn.push(issue);
          }
        }
      }

      addCounts(totals, constructs);
      fields.push({
        type: source.type,
        table: source.table,
        field,
        rows: rows.length,
        nonEmpty,
        characters,
        constructs,
        pullquotesOutsideBlog: source.type === "blog" ? 0 : constructs.pullquotes,
        videosOutsideBlog: source.type === "blog" ? 0 : constructs.videos,
      });
    }

    const breakout = childSummary(db, source, source.breakoutTable, source.breakoutColumn, "content");
    if (breakout) breakouts.push(breakout);
    const footnote = childSummary(db, source, source.footnoteTable, source.footnoteColumn, "content");
    if (footnote) footnotes.push(footnote);
    if (source.headingsColumn) {
      const row = db
        .prepare(
          `SELECT COUNT(*) AS rows,
                  SUM(CASE WHEN ${source.headingsColumn} IS NOT NULL
                            AND trim(${source.headingsColumn}) <> ''
                           THEN 1 ELSE 0 END) AS non_empty,
                  COALESCE(SUM(length(${source.headingsColumn})), 0) AS characters
           FROM ${source.table}`,
        )
        .get();
      headingsColumns.push({
        type: source.type,
        table: source.table,
        column: source.headingsColumn,
        rows: row.rows,
        nonEmpty: row.non_empty ?? 0,
        characters: row.characters,
      });
    }
  }

  return {
    fields,
    totals,
    markerIssues,
    breakouts,
    headingsColumns,
    footnotes,
    retainedOriginals: auditRetainedOriginals(db),
    documents: auditDocuments(db),
  };
}

/**
 * Verify retained pre-conversion bodies against their hashes. The table
 * arrives with the format-marker migration; before it, there is nothing
 * to verify and the report says so.
 *
 * @param {import('better-sqlite3').Database} db
 * @returns {{present: boolean, rows: number, hashMismatches: object[]}}
 */
function auditRetainedOriginals(db) {
  const table = db
    .prepare(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'rich_text_originals'",
    )
    .get();
  if (!table) return { present: false, rows: 0, hashMismatches: [] };
  const rows = db
    .prepare(
      `SELECT table_name, record_id, field_name, original_body, original_hash
       FROM rich_text_originals ORDER BY table_name, record_id, field_name`,
    )
    .all();
  const hashMismatches = [];
  for (const row of rows) {
    const hash = crypto
      .createHash("sha256")
      .update(row.original_body ?? "", "utf8")
      .digest("hex");
    if (hash !== row.original_hash) {
      hashMismatches.push({
        table: row.table_name,
        recordId: row.record_id,
        field: row.field_name,
      });
    }
  }
  return { present: true, rows: rows.length, hashMismatches };
}

/**
 * The linter verdict for a report: failures fail --check, warnings do not.
 * A failure is a construct a converter would have to guess at; counts of
 * convertible constructs are evidence, not failures.
 *
 * @param {object} report - From auditRichText().
 * @returns {{ failures: string[], warnings: string[] }}
 */
function checkReport(report) {
  const t = report.totals;
  const failures = [];
  const fail = (count, label) => {
    if (count > 0) failures.push(`${count} ${label}`);
  };
  fail(t.hashLines, "hash line(s) no heading rule matches (#### / #x)");
  fail(t.rawHtml, "raw HTML tag(s) typed as text");
  fail(t.strayShortcodes, "stray shortcode(s) no grammar accepts");
  fail(t.markersInHeadings, "marker(s) inside headings");
  fail(t.markersInLists, "marker(s) inside lists");
  fail(t.markersInTables, "marker(s) inside tables");
  fail(
    report.fields.reduce((sum, f) => sum + f.pullquotesOutsideBlog, 0),
    "pull quote(s) outside blog posts, where they stay literal",
  );
  fail(
    report.fields.reduce((sum, f) => sum + f.videosOutsideBlog, 0),
    "video(s) outside blog posts, where they stay literal",
  );
  fail(report.markerIssues.unknownMla.length, "[mla:N] marker(s) citing a missing source");
  fail(report.markerIssues.unlinkedMla.length, "[mla:N] marker(s) citing an unlinked source");
  fail(report.markerIssues.unknownId.length, "[id:N] marker(s) citing a missing identifier");
  fail(report.markerIssues.unlinkedId.length, "[id:N] marker(s) citing an unlinked identifier");
  fail(report.markerIssues.unknownFn.length, "[fn:N] marker(s) with no footnote at that position");
  if (report.retainedOriginals) {
    fail(
      report.retainedOriginals.hashMismatches.length,
      "retained original(s) whose hash does not match the stored body",
    );
  }

  fail(report.documents.invalid.length, "document body(ies) that do not validate");
  fail(report.documents.broken.length, "citation or identifier node(s) with a missing or unlinked row");
  fail(report.documents.staleShadows.length, "plain-text shadow(s) that differ from their document");

  const warnings = [];
  if (t.markersInBlockquotes > 0) {
    warnings.push(`${t.markersInBlockquotes} marker(s) inside blockquotes`);
  }
  for (const heading of report.headingsColumns) {
    if (heading.nonEmpty > 0) {
      warnings.push(
        `${heading.table}.${heading.column} is non-empty on ${heading.nonEmpty} row(s); ` +
          "no public page reads it",
      );
    }
  }
  for (const breakout of report.breakouts) {
    if (breakout.rows > 0) {
      warnings.push(
        `${breakout.table} holds ${breakout.rows} breakout row(s); ` +
          "no public page renders them",
      );
    }
  }
  return { failures, warnings };
}

function constructLine(c) {
  return (
    `headings #/##/### ${c.headings1}/${c.headings2}/${c.headings3}, ` +
    `hash lines ${c.hashLines}, lists ${c.unorderedLists}+${c.orderedLists} ` +
    `(${c.unorderedListItems}+${c.orderedListItems} items), ` +
    `blockquotes ${c.blockquotes} (${c.blockquoteLines} lines), ` +
    `tables ${c.tables} (${c.tableBodyRows} body rows, align ` +
    `${c.tableAlignLeft}/${c.tableAlignCenter}/${c.tableAlignRight}, ` +
    `widths ${c.tableWidths}, colspan ${c.tableColspans}, ` +
    `rowspan ${c.tableRowspans}, continue ${c.tableContinueCells}), ` +
    `bold ${c.bold}, italic ${c.italic}, highlight ${c.highlight}, ` +
    `forced breaks ${c.forcedBreaks}, figures ${c.figures} ` +
    `(extended ${c.figuresExtended}, JSON ${c.figuresJson}, pictureId ${c.pictureIds}), ` +
    `pull quotes ${c.pullquotes}, videos ${c.videos}, ` +
    `markers mla/id/fn ${c.mlaMarkers}/${c.idMarkers}/${c.fnMarkers}, ` +
    `markers in headings/lists/tables/blockquotes ` +
    `${c.markersInHeadings}/${c.markersInLists}/${c.markersInTables}/${c.markersInBlockquotes}, ` +
    `raw HTML ${c.rawHtml}, stray shortcodes ${c.strayShortcodes}`
  );
}

function formatReport(report) {
  const lines = [];
  for (const f of report.fields) {
    lines.push(
      `${f.type} ${f.table}.${f.field}: ${f.rows} row(s), ${f.nonEmpty} non-empty, ` +
        `${f.characters} character(s)`,
    );
    lines.push(`  ${constructLine(f.constructs)}`);
  }
  lines.push(`Totals: ${constructLine(report.totals)}`);
  for (const [label, issues] of [
    ["Unknown [mla:N]", report.markerIssues.unknownMla],
    ["Unlinked [mla:N]", report.markerIssues.unlinkedMla],
    ["Unknown [id:N]", report.markerIssues.unknownId],
    ["Unlinked [id:N]", report.markerIssues.unlinkedId],
    ["Unknown [fn:N]", report.markerIssues.unknownFn],
  ]) {
    lines.push(`${label}: ${issues.length}`);
    for (const issue of issues) {
      lines.push(
        `  ${issue.source} ${issue.item_id} ${issue.field} cites [${issue.marker}] x${issue.occurrences}`,
      );
    }
  }
  for (const b of report.breakouts) {
    lines.push(
      `Breakouts ${b.table}: ${b.rows} row(s) on ${b.parents} ${b.type}(s), ` +
        `${b.nonEmpty} non-empty, ${b.characters} character(s)`,
    );
  }
  for (const h of report.headingsColumns) {
    lines.push(
      `Headings column ${h.table}.${h.column}: ${h.nonEmpty} of ${h.rows} row(s) non-empty, ` +
        `${h.characters} character(s)`,
    );
  }
  if (report.retainedOriginals) {
    const retained = report.retainedOriginals;
    lines.push(
      retained.present
        ? `Retained originals: ${retained.rows} row(s), ${retained.hashMismatches.length} hash mismatch(es)`
        : "Retained originals: table absent",
    );
    for (const mismatch of retained.hashMismatches) {
      lines.push(
        `  ${mismatch.table} ${mismatch.recordId} ${mismatch.field} hash does not match`,
      );
    }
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
  for (const fn of report.footnotes) {
    lines.push(
      `Footnotes ${fn.table}: ${fn.rows} row(s) on ${fn.parents} ${fn.type}(s), ` +
        `${fn.characters} character(s)`,
    );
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

module.exports = { SOURCES, countBody, auditRichText, auditDocuments, auditRetainedOriginals, checkReport, formatReport, parseArgs, run };
