#!/usr/bin/env node
// rebuild-thumbnails.js — cuts again every picture thumbnail that is smaller
// than a new upload would get, from the picture's stored main copy.
//
// A small thumbnail is soft in a retina list box. Uploads are cached as immutable, so the new thumbnail gets a new file name.
// The registry row and each evidence row whose thumbnail_path named the old
// file are pointed at the new one. The old file stays on disk as an orphan;
// api/scripts/check-pictures.js --apply removes it after its audit is approved.
// A picture whose main copy is no larger than its thumbnail is skipped, because
// a rebuild would add no pixels. GIFs never have thumbnails.
//
// Dry run by default; --apply writes. Not a deploy step: deploy.sh never runs
// it, and it changes production rows, so run it on the VPS only after a backup.
//
// Run:  node api/scripts/rebuild-thumbnails.js          (dry run)
//       node api/scripts/rebuild-thumbnails.js --apply  (writes)

const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const sharp = require("sharp");
const pictureModel = require("../models/picture.model");
const { makeThumbnailBuffer, THUMBNAIL_WIDTH } = require("../lib/image-intake");
const { safeWriteFile } = require("../lib/io-guard");

const UPLOADS_ROOT = path.resolve(__dirname, "..", "..", "public", "uploads");

function fileFor(uploadsRoot, storedPath) {
  return path.join(uploadsRoot, storedPath.slice("/uploads/".length));
}

/** The folder of a stored path, with its trailing slash: `/uploads/2026/12/`. */
function storedDirectory(storedPath) {
  return storedPath.slice(0, storedPath.lastIndexOf("/") + 1);
}

function extensionOf(storedPath) {
  return path.extname(storedPath).slice(1).toLowerCase().replace("jpeg", "jpg");
}

/** Size as a browser draws it: EXIF orientations 5 to 8 turn the picture a quarter. */
async function uprightSize(file) {
  const { width, height, orientation } = await sharp(file).metadata();
  return orientation >= 5 ? { width: height, height: width } : { width, height };
}

// The width makeThumbnailBuffer() gives this main copy.
function thumbnailWidthFor({ width, height }) {
  const scale = Math.min(1, THUMBNAIL_WIDTH / Math.min(width, height));
  return Math.round(width * scale);
}

/** Every registry row that has a thumbnail, read a page at a time. */
function thumbnailedPictures(database) {
  const rows = [];
  for (let page = 1; ; page += 1) {
    const result = pictureModel.listPictures({ page, limit: 100, database });
    rows.push(...result.items.filter((picture) => picture.thumb_path));
    if (page >= result.totalPages) return rows;
  }
}

/**
 * Whether a thumbnail should be cut again: it is narrower than a new upload's
 * would be. A reason is given when the picture cannot be checked, so the run
 * reports it.
 *
 * @param {string} uploadsRoot - Folder that holds the `/uploads/...` files.
 * @param {{image_path: string, thumb_path: string}} picture - Registry row.
 * @returns {Promise<{rebuild: boolean, reason: string|null, thumbWidth: number, target: number}>}
 */
async function inspectThumbnail(uploadsRoot, picture) {
  const none = { rebuild: false, reason: null, thumbWidth: 0, target: 0 };
  if (/\.gif$/i.test(picture.image_path)) return none;
  const thumbFile = fileFor(uploadsRoot, picture.thumb_path);
  const mainFile = fileFor(uploadsRoot, picture.image_path);
  if (!fs.existsSync(thumbFile) || !fs.existsSync(mainFile)) {
    return { ...none, reason: "thumbnail or main file is missing" };
  }
  const thumbWidth = (await uprightSize(thumbFile)).width;
  const target = thumbnailWidthFor(await uprightSize(mainFile));
  // One pixel of slack, so a rounding difference cannot rebuild on every run.
  return { rebuild: thumbWidth < target - 1, reason: null, thumbWidth, target };
}

/**
 * Write a new thumbnail file, then point the registry row and every evidence
 * copy of the old name at it, in one transaction.
 *
 * @returns {Promise<string>} The new stored thumbnail path.
 */
async function rebuildOne(database, uploadsRoot, picture, repointEvidence) {
  const ext = extensionOf(picture.image_path);
  const mainBytes = fs.readFileSync(fileFor(uploadsRoot, picture.image_path));
  const thumbBytes = await makeThumbnailBuffer(mainBytes, ext);
  const nextPath = `${storedDirectory(picture.image_path)}${crypto.randomUUID()}_thumb.${ext}`;
  if (!safeWriteFile(fileFor(uploadsRoot, nextPath), thumbBytes).ok) {
    throw new Error(`could not write ${nextPath}`);
  }
  database.transaction(() => {
    pictureModel.updatePicture(picture.id, { thumb_path: nextPath }, database);
    repointEvidence.run({ next: nextPath, previous: picture.thumb_path });
  })();
  return nextPath;
}

/**
 * Rebuild every small thumbnail, or report what would be rebuilt when not applied.
 *
 * @param {import('better-sqlite3').Database} database - Database to read and update.
 * @param {string} uploadsRoot - Folder that holds the `/uploads/...` files.
 * @param {boolean} apply - False for a dry run that changes nothing.
 * @returns {Promise<{candidates: number, rebuilt: number, skipped: number}>}
 */
async function rebuildThumbnails(database, uploadsRoot, apply) {
  const repointEvidence = database.prepare(
    "UPDATE evidence SET thumbnail_path = @next WHERE thumbnail_path = @previous",
  );
  const summary = { candidates: 0, rebuilt: 0, skipped: 0 };

  for (const picture of thumbnailedPictures(database)) {
    const check = await inspectThumbnail(uploadsRoot, picture);
    if (check.reason) {
      console.warn(`  [skip]  picture ${picture.id} — ${check.reason}: ${picture.thumb_path}`);
      summary.skipped++;
      continue;
    }
    if (!check.rebuild) continue;

    summary.candidates++;
    const line = `picture ${picture.id} — ${check.thumbWidth} px to ${check.target} px wide: ${picture.thumb_path}`;
    if (!apply) {
      console.log(`  [dry-run] ${line}`);
      continue;
    }

    try {
      const nextPath = await rebuildOne(database, uploadsRoot, picture, repointEvidence);
      console.log(`  [applied] ${line} -> ${nextPath}`);
      summary.rebuilt++;
    } catch (err) {
      console.warn(`  [skip]  picture ${picture.id} — ${err.message}`);
      summary.skipped++;
    }
  }

  return summary;
}

async function main() {
  const apply = process.argv.includes("--apply");
  console.log(
    apply
      ? "Running in APPLY mode — thumbnails are rebuilt and rows updated.\n"
      : "Running in DRY-RUN mode — nothing is written. Pass --apply to write.\n",
  );
  const db = require("../config");
  const { candidates, rebuilt, skipped } = await rebuildThumbnails(db, UPLOADS_ROOT, apply);
  console.log(`\n${candidates} candidate thumbnail(s), ${rebuilt} rebuilt, ${skipped} skipped.`);
}

if (require.main === module) {
  main().catch((err) => {
    console.error("rebuild-thumbnails failed:", err);
    process.exit(1);
  });
}

module.exports = { rebuildThumbnails };
