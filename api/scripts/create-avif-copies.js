#!/usr/bin/env node
// create-avif-copies.js — writes the AVIF copy of each evidence picture that
// has none, for pictures stored before intake made one. deploy.sh runs it
// before `npm run pages`, so the generated preloads name the copies.
//
// It adds files only: no database write, and an existing copy is left alone,
// because uploads are cached as immutable.
//
// Run:  node scripts/create-avif-copies.js

const fs = require("fs");
const path = require("path");
const { createAvifCopy, avifPathFor, existingAvifPath } = require("../lib/image-display-copy");

const UPLOADS_ROOT = path.resolve(__dirname, "..", "..", "public", "uploads");

/**
 * @param {import('better-sqlite3').Database} db - Database to read.
 * @param {string} uploadsRoot - Folder that holds the `/uploads/...` files.
 * @returns {Promise<{written: number, skipped: number}>} `skipped` counts the
 *   sources that are missing or gain nothing as AVIF.
 */
async function createAvifCopies(db, uploadsRoot) {
  const rows = db
    .prepare("SELECT image, image_display_path FROM evidence WHERE image LIKE '/uploads/%'")
    .iterate();
  const sources = new Set();
  for (const row of rows) {
    for (const source of [row.image, row.image_display_path]) {
      if (source && avifPathFor(source) !== source) sources.add(source);
    }
  }

  const fileFor = (storedPath) => path.join(uploadsRoot, storedPath.slice("/uploads/".length));
  let written = 0;
  let skipped = 0;
  for (const source of sources) {
    if (existingAvifPath(source, uploadsRoot)) continue;
    const file = fileFor(source);
    const ext = path.extname(file).slice(1).toLowerCase().replace("jpeg", "jpg");
    const avif = fs.existsSync(file) ? await createAvifCopy(fs.readFileSync(file), ext) : null;
    if (!avif) {
      skipped++;
      continue;
    }
    fs.writeFileSync(fileFor(avifPathFor(source)), avif);
    written++;
  }
  return { written, skipped };
}

async function main() {
  const db = require("../config");
  const { written, skipped } = await createAvifCopies(db, UPLOADS_ROOT);
  console.log(`[avif] ${written} copies written, ${skipped} skipped`);
}

if (require.main === module) {
  main().catch((err) => {
    console.error("create-avif-copies failed:", err);
    process.exit(1);
  });
}

module.exports = { createAvifCopies };
