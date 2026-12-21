#!/usr/bin/env node
// check-pictures.js — audit, lint and repair the picture registry against
// the files under public/uploads/ and every record that references one.
//
// --audit reports only. --check is the linter: it exits non-zero when a
// failure rule breaks, while metadata gaps and duplicate hashes are
// warnings, because publishing is never blocked for them. --register
// registers existing files and references and backfills canonical
// alt, caption and credit from the usages that hold them. --apply
// removes orphan files and stamps pictureId into document bodies.
// --regenerate-derivatives rebuilds missing thumbnail and display copies
// from the stored main copy. The three writing modes refuse without
// --approved, which stands for the audit report being approved first;
// --dry-run reports what a writing mode would do and writes nothing.
// Every mode prints its counts before it writes.
//
// External and /assets/ references are listed, never registered. A body
// the usage scan cannot read blocks orphan cleanup, because it might
// hold the picture an orphan file belongs to. Retained originals and
// plain-text shadows are never counted as usages.
//
// Run:  node api/scripts/check-pictures.js --audit
//       node api/scripts/check-pictures.js --check
//       node api/scripts/check-pictures.js --register --approved
//       node api/scripts/check-pictures.js --apply --approved
//       node api/scripts/check-pictures.js --regenerate-derivatives --approved
// Options: --db <path>  --uploads <path>  --dry-run

const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const pictureModel = require("../models/picture.model");
const { intakeImage, removeStoredImage } = require("../lib/image-intake");
const { DISPLAY_COPY_WIDTH } = require("../lib/image-display-copy");

let sharp;
try {
  sharp = require("sharp");
} catch {
  sharp = null;
}

const DEFAULT_UPLOADS_ROOT = path.resolve(__dirname, "..", "..", "public", "uploads");
const MODES = ["audit", "check", "register", "apply", "regenerate-derivatives"];
const WRITING_MODES = ["register", "apply", "regenerate-derivatives"];

// Body fields whose figure grammar and placement this linter owns, and
// whose document bodies --apply may stamp a pictureId into. The usage
// scan itself lives in the picture model; this list is the write side.
const BODY_SOURCES = [
  { type: "evidence", table: "evidence", fields: [{ field: "description", format: "description_format" }] },
  { type: "challenges", table: "challenges", fields: [
    { field: "challenge_body", format: "challenge_body_format" },
    { field: "challenge_summary", format: "challenge_summary_format" },
  ] },
  { type: "responses", table: "responses", fields: [{ field: "response_content", format: "response_content_format" }] },
  { type: "essays", table: "context_essays", fields: [{ field: "essay_content", format: "essay_content_format" }] },
  { type: "blog-posts", table: "blog_posts", fields: [{ field: "blog_content", format: "blog_content_format" }] },
  { type: "historiography", table: "historiography", fields: [{ field: "essay_content", format: "essay_content_format" }] },
];

const THUMBNAIL_FIELDS = new Set([
  "blog_thumbnail",
  "news_article_thumbnail",
  "essay_thumbnail",
  "response_thumbnail",
  "historiography_thumbnail",
  "thumbnail_path",
]);

// The one shortcode grammar: src first, then caption, alt, credit, align
// and size in that order, double-quoted. Older shortcodes without alt or
// credit match it unchanged.
const FIGURE_GRAMMAR =
  /^\[figure src="([^"]*)"(?: caption="([^"]*)")?(?: alt="([^"]*)")?(?: credit="([^"]*)")?(?: align="(left|right)")?(?: size="([1-9]\d*x[1-9]\d*)")?\]$/;
const FIGURE_OPEN = /\[figure\b[^\]]*\]?/g;

function isStoredPath(value) {
  return typeof value === "string" && value.startsWith("/uploads/");
}

function isExternalReference(value) {
  return (
    typeof value === "string" &&
    (/^https?:\/\//i.test(value) || value.startsWith("//") || value.startsWith("/assets/"))
  );
}

function isRasterPath(value) {
  return /\.(jpe?g|png|gif|webp)$/i.test(String(value).split(/[?#]/)[0]);
}

function fileFor(uploadsRoot, storedPath) {
  return path.join(uploadsRoot, storedPath.slice("/uploads/".length).split(/[?#]/)[0]);
}

/**
 * Every upload under the uploads root, as stored `/uploads/...` paths. Dot
 * files (.gitkeep) are not uploads: listed here, --apply would remove them.
 */
function listUploadFiles(uploadsRoot) {
  const found = [];
  const walk = (dir) => {
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (entry.name.startsWith(".")) continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile()) {
        found.push(`/uploads/${path.relative(uploadsRoot, full).split(path.sep).join("/")}`);
      }
    }
  };
  walk(uploadsRoot);
  return found.sort();
}

/** The whole registry, a page at a time so the read stays bounded. */
function allPictures(database) {
  const rows = [];
  let page = 1;
  for (;;) {
    const result = pictureModel.listPictures({ page, limit: 100, database });
    rows.push(...result.items);
    if (page >= result.totalPages) return rows;
    page += 1;
  }
}

/**
 * Figure-node problems in one document body. This linter owns figure
 * validity, so it checks the figure contract itself rather than calling
 * the record validator: that import would cycle Pictures back into a
 * record module that uses the picker.
 */
function documentFigureProblems(parsed) {
  if (!parsed || parsed.version !== 1 || !Array.isArray(parsed.blocks)) {
    return ["document body is not a version 1 document"];
  }
  const problems = [];
  const walk = (node) => {
    if (!node || typeof node !== "object") return;
    if (node.type === "figure") {
      if (typeof node.src !== "string" || !isStoredPath(node.src) || !isRasterPath(node.src)) {
        problems.push(`figure src is not a stored raster path: ${node.src}`);
      }
      if (node.pictureId !== null && node.pictureId !== undefined &&
          !Number.isInteger(node.pictureId)) {
        problems.push(`figure pictureId is not a registry id or null: ${node.pictureId}`);
      }
      if (node.align !== null && node.align !== undefined &&
          node.align !== "left" && node.align !== "right") {
        problems.push(`figure align is not null, left or right: ${node.align}`);
      }
      if (node.size !== null && node.size !== undefined &&
          !/^[1-9]\d*x[1-9]\d*$/.test(node.size)) {
        problems.push(`figure size is not a width-by-height pair: ${node.size}`);
      }
      for (const field of ["caption", "alt", "credit"]) {
        if (node[field] !== null && node[field] !== undefined &&
            typeof node[field] !== "string") {
          problems.push(`figure ${field} is not text: ${node[field]}`);
        }
      }
    }
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach(walk);
      else if (value && typeof value === "object") walk(value);
    }
  };
  parsed.blocks.forEach(walk);
  return problems;
}

/** Figure grammar and placement problems in every body field. */
function figureProblems(database) {
  const problems = [];
  for (const source of BODY_SOURCES) {
    const columns = ["id"];
    for (const { field, format } of source.fields) columns.push(field, format);
    const rows = database
      .prepare(`SELECT ${[...new Set(columns)].join(", ")} FROM ${source.table}`)
      .all();
    for (const row of rows) {
      for (const { field, format } of source.fields) {
        const text = row[field];
        if (typeof text !== "string" || !text) continue;
        const where = { record_type: source.type, record_id: row.id, field };
        if (row[format] === "document") {
          let parsed;
          try {
            parsed = JSON.parse(text);
          } catch {
            problems.push({ ...where, problem: "document body is not valid JSON" });
            continue;
          }
          for (const problem of documentFigureProblems(parsed)) {
            problems.push({ ...where, problem });
          }
          continue;
        }
        if (row[format] !== "markdown") {
          problems.push({ ...where, problem: `unknown body format "${row[format]}"` });
          continue;
        }
        for (const match of text.matchAll(FIGURE_OPEN)) {
          const grammar = FIGURE_GRAMMAR.exec(match[0]);
          if (!grammar) {
            problems.push({ ...where, problem: `figure shortcode breaks the grammar: ${match[0]}` });
            continue;
          }
          if (!isStoredPath(grammar[1]) || !isRasterPath(grammar[1])) {
            problems.push({ ...where, problem: `figure src is not a stored raster path: ${grammar[1]}` });
          }
          // Placement: a figure stands in its own paragraph, with a blank
          // line around it or the start or end of the body.
          const before = text.slice(0, match.index);
          const after = text.slice(match.index + match[0].length);
          const placed =
            (before === "" || /\n\s*\n\s*$/.test(before)) &&
            (after === "" || /^\s*\n\s*\n/.test(after) || /^\s*$/.test(after));
          if (!placed) {
            problems.push({ ...where, problem: "figure is not in its own paragraph" });
          }
        }
      }
    }
  }
  return problems;
}

/** Read the registry, the files and the usages once, and name every gap. */
function collect(database, uploadsRoot) {
  const pictures = allPictures(database);
  const usages = pictureModel.listPictureUsages(null, database);
  const files = listUploadFiles(uploadsRoot);
  const fileSet = new Set(files);

  const registryPaths = new Map();
  for (const picture of pictures) {
    for (const kind of ["image_path", "thumb_path", "display_path"]) {
      if (picture[kind] && !registryPaths.has(picture[kind])) {
        registryPaths.set(picture[kind], { picture, kind });
      }
    }
  }
  const usedPaths = new Set(usages.map((usage) => usage.path).filter(Boolean));

  const findings = {
    orphan_files: files.filter((file) => !registryPaths.has(file) && !usedPaths.has(file)),
    missing_registry_files: [],
    missing_reference_files: [],
    unregistered_references: [],
    external_references: [],
    missing_alt: [],
    missing_caption: [],
    missing_credit: [],
    invalid_figures: figureProblems(database),
    thumbnail_full_size: [],
    missing_derivatives: [],
    thumbnail_alt_gaps: [],
    duplicate_content_hashes: [],
    unreadable_bodies: usages.filter((usage) => usage.unreadable),
    invalid_registry_rows: [],
  };

  for (const picture of pictures) {
    for (const kind of ["image_path", "thumb_path", "display_path"]) {
      const stored = picture[kind];
      if (stored && isStoredPath(stored) && !fileSet.has(stored)) {
        findings.missing_registry_files.push({ id: picture.id, field: kind, path: stored });
      }
    }
    if (!isStoredPath(picture.image_path) || !isRasterPath(picture.image_path)) {
      findings.invalid_registry_rows.push({
        id: picture.id,
        problem: `image_path is not a stored raster path: ${picture.image_path}`,
      });
    }
    if (picture.is_decorative && picture.alt) {
      findings.invalid_registry_rows.push({
        id: picture.id,
        problem: "decorative picture carries alt text",
      });
    }
    if (!picture.is_decorative && !(picture.alt || "").trim()) {
      findings.missing_alt.push({ id: picture.id, path: picture.image_path });
    }
    if (!(picture.caption || "").trim()) {
      findings.missing_caption.push({ id: picture.id, path: picture.image_path });
    }
    if (!(picture.credit || "").trim()) {
      findings.missing_credit.push({ id: picture.id, path: picture.image_path });
    }
    // A GIF has no derivative copies by rule, and a picture no wider than
    // the display width needs no display copy; neither is a gap.
    if (!/\.gif$/i.test(picture.image_path)) {
      if (!picture.thumb_path) {
        findings.missing_derivatives.push({ id: picture.id, path: picture.image_path, missing: "thumb_path" });
      }
      if (!picture.display_path && picture.width > DISPLAY_COPY_WIDTH) {
        findings.missing_derivatives.push({ id: picture.id, path: picture.image_path, missing: "display_path" });
      }
    }
  }

  const byHash = new Map();
  for (const picture of pictures) {
    if (!picture.content_hash) continue;
    const group = byHash.get(picture.content_hash) || [];
    group.push(picture.id);
    byHash.set(picture.content_hash, group);
  }
  for (const [contentHash, ids] of byHash) {
    if (ids.length > 1) findings.duplicate_content_hashes.push({ content_hash: contentHash, ids });
  }

  for (const usage of usages) {
    if (!usage.path) continue;
    if (isExternalReference(usage.path) || !isStoredPath(usage.path)) {
      findings.external_references.push(usage);
      continue;
    }
    if (!fileSet.has(usage.path)) findings.missing_reference_files.push(usage);
    const registered = registryPaths.get(usage.path);
    if (!registered) {
      findings.unregistered_references.push(usage);
      continue;
    }
    // A thumbnail field holds the registered main path and the list read
    // joins the derivative, so the main path is correct there. Storing
    // the display copy in a thumbnail field is the full-size misuse.
    if (
      THUMBNAIL_FIELDS.has(usage.field) &&
      registered.kind === "display_path" &&
      registered.picture.thumb_path
    ) {
      findings.thumbnail_full_size.push(usage);
    }
    if (THUMBNAIL_FIELDS.has(usage.field)) {
      const effectiveAlt = usage.alt ?? registered.picture.alt;
      if (!registered.picture.is_decorative && !(effectiveAlt || "").trim()) {
        findings.thumbnail_alt_gaps.push(usage);
      }
    }
  }

  return { pictures, usages, files, findings };
}

const FAILURE_RULES = [
  "orphan_files",
  "missing_registry_files",
  "missing_reference_files",
  "unregistered_references",
  "invalid_figures",
  "thumbnail_full_size",
  "unreadable_bodies",
  "invalid_registry_rows",
];
const WARNING_RULES = [
  "missing_alt",
  "missing_caption",
  "missing_credit",
  "missing_derivatives",
  "thumbnail_alt_gaps",
  "duplicate_content_hashes",
  "external_references",
];

function countsOf(findings) {
  const counts = {};
  for (const [rule, items] of Object.entries(findings)) counts[rule] = items.length;
  counts.failures = FAILURE_RULES.reduce((sum, rule) => sum + findings[rule].length, 0);
  counts.warnings = WARNING_RULES.reduce((sum, rule) => sum + findings[rule].length, 0);
  return counts;
}

async function pictureFacts(uploadsRoot, storedPath) {
  const buffer = fs.readFileSync(fileFor(uploadsRoot, storedPath));
  let width = null;
  let height = null;
  if (sharp) {
    try {
      const metadata = await sharp(buffer).metadata();
      width = metadata.width ?? null;
      height = metadata.height ?? null;
    } catch (err) {
      console.warn(`Could not read the size of ${storedPath}:`, err.message);
    }
  }
  return {
    content_hash: crypto.createHash("sha256").update(buffer).digest("hex"),
    width,
    height,
  };
}

/** The main path a derivative file belongs to, or null. */
function derivativeBase(storedPath) {
  const match = /^(.*)_(thumb|720)(\.[^.]+)$/.exec(storedPath);
  return match ? `${match[1]}${match[3]}` : null;
}

/**
 * Register existing files and references, and backfill canonical
 * metadata from usages. Returns what changed, or would change dry.
 */
async function registerExisting(database, uploadsRoot, state, dryRun) {
  const changed = { registered: [], metadata_backfilled: [], derivatives_attached: [] };
  const { pictures, usages, files } = state;
  const fileSet = new Set(files);
  const byPath = new Map();
  for (const picture of pictures) {
    for (const kind of ["image_path", "thumb_path", "display_path"]) {
      if (picture[kind] && !byPath.has(picture[kind])) byPath.set(picture[kind], picture);
    }
  }

  const candidates = new Set();
  for (const usage of usages) {
    if (isStoredPath(usage.path) && fileSet.has(usage.path) && !byPath.has(usage.path)) {
      candidates.add(usage.path);
    }
  }
  for (const file of files) {
    if (!byPath.has(file) && isRasterPath(file)) candidates.add(file);
  }

  // A derivative file whose main copy exists attaches to that picture
  // rather than registering as a picture of its own.
  const mains = [];
  for (const candidate of [...candidates].sort()) {
    const base = derivativeBase(candidate);
    if (base && fileSet.has(base) && base !== candidate) {
      const owner = byPath.get(base);
      const kind = candidate.includes("_thumb.") ? "thumb_path" : "display_path";
      if (owner && !owner[kind]) {
        if (!dryRun) {
          pictureModel.updatePicture(owner.id, { [kind]: candidate }, database);
          owner[kind] = candidate;
        }
        changed.derivatives_attached.push({ id: owner.id, field: kind, path: candidate });
      }
      continue;
    }
    mains.push(candidate);
  }

  for (const storedPath of mains) {
    const facts = await pictureFacts(uploadsRoot, storedPath);
    const thumb = storedPath.replace(/(\.[^.]+)$/, "_thumb$1");
    const display = storedPath.replace(/(\.[^.]+)$/, "_720$1");
    const row = {
      image_path: storedPath,
      thumb_path: fileSet.has(thumb) ? thumb : null,
      display_path: fileSet.has(display) ? display : null,
      ...facts,
    };
    if (dryRun) {
      changed.registered.push({ path: storedPath });
      byPath.set(storedPath, { id: null, ...row, alt: null, caption: null, credit: null });
    } else {
      const created = pictureModel.createPicture(row, database);
      changed.registered.push({ id: created.id, path: storedPath });
      byPath.set(storedPath, created);
      pictures.push(created);
    }
  }

  // Canonical metadata comes from the first usage that holds each value,
  // and only fills a gap: a value already on the registry row wins.
  for (const usage of usages) {
    const picture = usage.path ? byPath.get(usage.path) : null;
    if (!picture || !picture.id) continue;
    const fill = {};
    for (const field of ["alt", "caption", "credit"]) {
      if (!(picture[field] || "").trim() && (usage[field] || "").trim()) {
        fill[field] = usage[field];
      }
    }
    if (!Object.keys(fill).length) continue;
    if (picture.is_decorative && fill.alt) delete fill.alt;
    if (!Object.keys(fill).length) continue;
    if (!dryRun) {
      pictureModel.updatePicture(picture.id, fill, database);
      Object.assign(picture, fill);
    }
    changed.metadata_backfilled.push({ id: picture.id, fields: Object.keys(fill) });
  }

  return changed;
}

/** Stamp pictureId into document figure nodes that name a registered path. */
function stampPictureIds(database, pictures, dryRun) {
  const byPath = new Map(pictures.map((picture) => [picture.image_path, picture.id]));
  const stamped = [];
  const walk = (node) => {
    let count = 0;
    if (Array.isArray(node)) {
      for (const item of node) count += walk(item);
    } else if (node && typeof node === "object") {
      if (node.type === "figure" && byPath.has(node.src) && node.pictureId !== byPath.get(node.src)) {
        node.pictureId = byPath.get(node.src);
        count += 1;
      }
      for (const value of Object.values(node)) count += walk(value);
    }
    return count;
  };

  for (const source of BODY_SOURCES) {
    const columns = ["id"];
    for (const { field, format } of source.fields) columns.push(field, format);
    const rows = database
      .prepare(`SELECT ${[...new Set(columns)].join(", ")} FROM ${source.table}`)
      .all();
    for (const row of rows) {
      for (const { field, format } of source.fields) {
        if (row[format] !== "document" || typeof row[field] !== "string") continue;
        let parsed;
        try {
          parsed = JSON.parse(row[field]);
        } catch {
          continue;
        }
        const count = walk(parsed);
        if (!count) continue;
        if (!dryRun) {
          database
            .prepare(`UPDATE ${source.table} SET ${field} = ? WHERE id = ?`)
            .run(JSON.stringify(parsed), row.id);
        }
        stamped.push({ record_type: source.type, record_id: row.id, field, figures: count });
      }
    }
  }
  return stamped;
}

/** Rebuild missing derivatives from each stored main copy. */
async function regenerateDerivatives(database, uploadsRoot, pictures, dryRun) {
  const changed = { regenerated: [], failed: [] };
  for (const picture of pictures) {
    if (/\.gif$/i.test(picture.image_path)) continue;
    const needsThumb = !picture.thumb_path;
    const needsDisplay = !picture.display_path && picture.width > DISPLAY_COPY_WIDTH;
    if (!needsThumb && !needsDisplay) continue;
    const mainFile = fileFor(uploadsRoot, picture.image_path);
    if (!fs.existsSync(mainFile)) {
      changed.failed.push({ id: picture.id, path: picture.image_path, reason: "main file is missing" });
      continue;
    }
    if (dryRun) {
      changed.regenerated.push({ id: picture.id, path: picture.image_path });
      continue;
    }
    const stored = await intakeImage(fs.readFileSync(mainFile), { uploadsRoot });
    const update = {};
    if (needsThumb && stored.thumb_path) update.thumb_path = stored.thumb_path;
    if (needsDisplay && stored.display_path) update.display_path = stored.display_path;
    // The intake stored a fresh main copy beside the derivatives; the
    // registered main path does not move, so that copy and any derivative
    // the registry did not take are removed again.
    const keep = new Set(Object.values(update));
    removeStoredImage(
      [stored.image_path, stored.thumb_path, stored.display_path].filter(
        (storedPath) => storedPath && !keep.has(storedPath),
      ),
      { uploadsRoot },
    );
    if (!Object.keys(update).length) {
      changed.failed.push({ id: picture.id, path: picture.image_path, reason: "derivative could not be made" });
      continue;
    }
    pictureModel.updatePicture(picture.id, update, database);
    Object.assign(picture, update);
    changed.regenerated.push({ id: picture.id, path: picture.image_path, fields: Object.keys(update) });
  }
  return changed;
}

/**
 * Run one mode and return its report. Writing modes change nothing
 * without `approved`, and nothing at all under `dryRun`.
 *
 * @param {{database?: object, uploadsRoot?: string, mode?: string,
 *   approved?: boolean, dryRun?: boolean, log?: Function}} [options]
 * @returns {Promise<object>} Counts, findings, changes and an exit code.
 */
async function checkPictures(options = {}) {
  const mode = options.mode || "audit";
  if (!MODES.includes(mode)) throw new Error(`Unknown mode: ${mode}`);
  const database = options.database || require("../config");
  const uploadsRoot = options.uploadsRoot || DEFAULT_UPLOADS_ROOT;
  const log = options.log || console.log;
  const dryRun = Boolean(options.dryRun);

  const state = collect(database, uploadsRoot);
  const counts = countsOf(state.findings);
  log(
    `Pictures: ${state.pictures.length} registered, ${state.files.length} files, ` +
      `${state.usages.length} usages. Failures: ${counts.failures}. Warnings: ${counts.warnings}.`,
  );
  for (const [rule, count] of Object.entries(counts)) {
    if (rule !== "failures" && rule !== "warnings" && count) log(`  ${rule}: ${count}`);
  }

  const report = { mode, dryRun, counts, findings: state.findings, changed: null, refused: false };

  if (WRITING_MODES.includes(mode) && !options.approved) {
    report.refused = true;
    report.exitCode = 2;
    log(
      `Refusing to run --${mode} without --approved: ` +
        "a writing mode runs only after the audit report is approved.",
    );
    return report;
  }

  if (mode === "register") {
    report.changed = await registerExisting(database, uploadsRoot, state, dryRun);
  } else if (mode === "apply") {
    if (state.findings.unreadable_bodies.length) {
      report.refused = true;
      report.exitCode = 2;
      log("Refusing orphan cleanup: a body the usage scan cannot read might hold a picture.");
      return report;
    }
    const orphans = state.findings.orphan_files;
    const removal = dryRun
      ? { removed: orphans, missing: [], refused: [], failed: [] }
      : removeStoredImage(orphans, { uploadsRoot });
    report.changed = {
      orphans_removed: removal.removed,
      orphan_removal_failures: removal.failed,
      picture_ids_stamped: stampPictureIds(database, state.pictures, dryRun),
    };
  } else if (mode === "regenerate-derivatives") {
    report.changed = await regenerateDerivatives(
      database,
      uploadsRoot,
      state.pictures,
      dryRun,
    );
  }

  if (report.changed) {
    for (const [kind, items] of Object.entries(report.changed)) {
      log(`  ${dryRun ? "would change" : "changed"} ${kind}: ${items.length}`);
    }
  }
  report.exitCode = mode === "check" && counts.failures ? 1 : 0;
  return report;
}

function parseArgs(argv) {
  const options = { mode: "audit", approved: false, dryRun: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg.startsWith("--") && MODES.includes(arg.slice(2))) options.mode = arg.slice(2);
    else if (arg === "--approved") options.approved = true;
    else if (arg === "--dry-run") options.dryRun = true;
    else if (arg === "--db") options.dbPath = argv[++i];
    else if (arg === "--uploads") options.uploadsRoot = argv[++i];
    else throw new Error(`Unknown argument: ${arg}`);
  }
  return options;
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.dbPath) {
    const Database = require("better-sqlite3");
    const readOnly = !WRITING_MODES.includes(options.mode) || !options.approved || options.dryRun;
    options.database = new Database(options.dbPath, { readonly: readOnly });
    options.database.pragma("foreign_keys = ON");
  }
  const report = await checkPictures(options);
  process.exitCode = report.exitCode;
}

if (require.main === module) {
  main().catch((err) => {
    console.error("check-pictures failed:", err.message);
    process.exit(1);
  });
}

module.exports = { checkPictures, parseArgs };
