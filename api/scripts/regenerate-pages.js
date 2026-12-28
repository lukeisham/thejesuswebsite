#!/usr/bin/env node
// regenerate-pages.js — batch static page regeneration CLI.
//
// Run by deploy.sh while the API is still serving, so a record can be published
// part way through a run. services/page-sync.js writes its page, and the cleanup
// here must not delete it.
//
// Run:  npm run pages   or   node scripts/regenerate-pages.js
//
// Also run by hand after a bulk content upload or a template change.

const fs = require("fs");
const path = require("path");
const { execSync } = require("child_process");
const { CONTENT_PAGES } = require("../config/content-pages");
// Held as a module object so that a test can publish part way through a run.
const pageGenerator = require("../services/page-generator");
const { writeSitePage } = require("../services/site-page-writer");
const { writeCollectionPage } = require("../services/collection-page-writer");
const { PAGE_KEYS: COLLECTION_PAGE_KEYS } = require("../models/collection-page.model");
const { CARD_PAGES, writeCardPage } = require("../services/page-card-writer");

/**
 * List git-tracked .html files in a directory (non-recursive basenames).
 * Static pages (arbor.html, search.html, ...) are tracked in git; generated
 * per-slug pages are not — so tracked files must never be treated as orphans.
 * Returns null if git is unavailable, so the caller can fail safe.
 */
function gitTrackedHtml(dir) {
  try {
    const out = execSync("git ls-files -z -- '*.html'", { cwd: dir });
    return new Set(
      out
        .toString("utf8")
        .split("\0")
        .filter((f) => f && !f.includes("/"))
        .map((f) => path.basename(f)),
    );
  } catch {
    return null;
  }
}

/**
 * Remove generated .html files in an output directory that no longer have
 * a matching published row in the database (JS-2: validate against DB before
 * deleting — never unlink based on filesystem state alone).
 *
 * index.html and [slug].html are always skipped — they are static assets
 * managed by git, not generated per-item pages.
 *
 * @param {object} config - The CONTENT_PAGES entry of one type
 * @param {() => string[]} readPublishedSlugs - Called after the files are listed.
 *   The API saves a record before it writes the page, so every new page in the
 *   listing is then in the answer. A list read earlier would delete those pages.
 * @returns {number} How many files were removed
 */
function cleanOrphans(config, readPublishedSlugs) {
  if (!fs.existsSync(config.outputDir)) return 0;

  // Git-tracked .html files are static assets, never generated pages, and
  // deleting one breaks a real route. If git is unavailable we cannot tell static from
  // generated, so fail safe and delete nothing.
  const tracked = gitTrackedHtml(config.outputDir);
  if (tracked === null) {
    console.warn(
      `[pages] WARN git unavailable — skipping orphan cleanup for ${config.type}`,
    );
    return 0;
  }

  const files = fs.readdirSync(config.outputDir);
  let removed = 0;

  // Build a set for O(1) lookup (JS-2: predictable performance even on
  // directories with many files).
  const slugSet = new Set(readPublishedSlugs());

  for (const file of files) {
    // Only consider .html files, and never delete the template or the index.
    if (
      !file.endsWith(".html") ||
      file === "[slug].html" ||
      file === "index.html" ||
      tracked.has(file)
    )
      continue;

    const slug = file.replace(/\.html$/, "");

    // Only remove files whose slug is NOT in the published set.
    if (!slugSet.has(slug)) {
      console.log(`[pages] Removing orphan: ${config.type}/${slug}`);
      const result = pageGenerator.removePage(config.type, slug);
      if (result.ok) removed++;
    }
  }

  return removed;
}

// ── Main ─────────────────────────────────────────────────────────────────────

// services/page-sync.js reads the same list to find a record with no page.
function readPublishedSlugs(config) {
  const db = require("../config");
  return db
    .prepare(
      `SELECT ${config.slugColumn} AS slug
       FROM ${config.table}
       WHERE published_draft = 1
         AND ${config.slugColumn} IS NOT NULL
         ${config.extraWhere || ""}`,
    )
    .all()
    .map((row) => row.slug);
}

/**
 * Write the page of each published record of one type, then remove the orphans.
 *
 * @param {string} type - A key of CONTENT_PAGES
 * @returns {{ generated: number, removed: number, errors: string[] }}
 */
function regenerateType(type) {
  const config = CONTENT_PAGES[type];
  let generated = 0;
  const errors = [];

  for (const slug of readPublishedSlugs(config)) {
    const result = pageGenerator.generatePage(type, slug);
    if (result.ok) {
      generated++;
    } else if (!result.unpublished) {
      // A record unpublished after the slug list was read is not a failure: it
      // has no row now, and cleanOrphans removes its page.
      errors.push(`${type}/${slug}: ${result.error}`);
    }
  }

  const removed = cleanOrphans(config, () => readPublishedSlugs(config));
  return { generated, removed, errors };
}

async function main() {
  let generated = 0;
  let removed = 0;
  const errors = [];

  for (const type of Object.keys(CONTENT_PAGES)) {
    const result = regenerateType(type);
    generated += result.generated;
    removed += result.removed;
    errors.push(...result.errors);
  }

  // The Home and About text: deploy.sh has just reset both files. A failure
  // leaves the committed wording in place, so it must not stop the deploy.
  for (const key of ["home", "about"]) {
    const result = writeSitePage(key);
    if (result.ok) generated++;
    else console.warn(`[pages] WARN ${key} page keeps its committed text: ${result.error}`);
  }

  for (const key of Object.keys(CARD_PAGES)) {
    const result = writeCardPage(key);
    if (result.ok) generated++;
    else console.warn(`[pages] WARN ${key} cards keep their committed text: ${result.error}`);
  }

  for (const key of COLLECTION_PAGE_KEYS) {
    const result = await writeCollectionPage(key);
    if (result.ok) generated++;
    else console.warn(`[pages] WARN ${key} collection page keeps its committed text: ${result.error}`);
  }

  console.log(`[pages] Generated: ${generated}`);
  if (removed > 0) {
    console.log(`[pages] Removed orphans: ${removed}`);
  }
  if (errors.length > 0) {
    console.error(`[pages] Errors (${errors.length}):`);
    for (const err of errors) {
      console.error(`  - ${err}`);
    }
    process.exit(1);
  }
}

// Only run main() when invoked directly (e.g. `node scripts/regenerate-pages.js`),
// not when require()d by tests.
if (require.main === module) {
  main();
}

module.exports = { cleanOrphans, gitTrackedHtml, readPublishedSlugs, regenerateType };
