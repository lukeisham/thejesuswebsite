#!/usr/bin/env node
// backfill-evidence-images.js — fills image_width, image_height,
// image_display_path and thumbnail_path for evidence rows saved before
// those columns existed, registering each picture it touches.
//
// For each evidence row with an `image` and no `image_width`, it reads
// the file and sends the bytes through the one upload pipeline, which
// standardises, makes the derivatives and registers the picture under a
// new file name. The row then points at the registered picture, with
// its alt and caption as the canonical metadata. The old file stays on
// disk: uploads are cached as immutable for a year, so rewriting in
// place would leave browsers and the edge with the old bytes. Anything
// the picture linter's --register mode already does is left to it; this
// script only repairs evidence rows that lack a stored size.
//
// Dry run by default; --apply writes. Not a deploy step: deploy.sh never
// runs it, and it changes production rows, so run it on the VPS only
// after a backup.
//
// Run:  node scripts/backfill-evidence-images.js          (dry run)
//       node scripts/backfill-evidence-images.js --apply  (writes)

const fs = require("fs");
const path = require("path");
const { uploadPicture } = require("../lib/picture-upload-service");

const UPLOADS_ROOT = path.resolve(__dirname, "..", "..", "public", "uploads");

/**
 * Backfill the picture size and derivatives of evidence rows.
 *
 * @param {import('better-sqlite3').Database} db - Database to read and update.
 * @param {string} uploadsRoot - Folder that holds the `/uploads/...` files.
 * @param {boolean} apply - False for a dry run that changes nothing.
 * @returns {Promise<{ candidates: number, updated: number, skipped: number }>}
 */
async function backfillEvidenceImages(db, uploadsRoot, apply) {
  const rows = db
    .prepare(
      "SELECT id, slug, image, image_alt, image_caption FROM evidence " +
        "WHERE image IS NOT NULL AND image != '' AND image_width IS NULL",
    )
    .all();
  const update = db.prepare(
    "UPDATE evidence SET image = @image, image_width = @width, " +
      "image_height = @height, image_display_path = @display, " +
      "thumbnail_path = @thumb WHERE id = @id",
  );

  let updated = 0;
  let skipped = 0;
  for (const row of rows) {
    const sourcePath = path.join(
      uploadsRoot,
      row.image.replace(/^\/uploads\//, ""),
    );
    if (!row.image.startsWith("/uploads/") || !fs.existsSync(sourcePath)) {
      console.warn(`  [skip]  ${row.slug} — no readable file at ${row.image}`);
      skipped++;
      continue;
    }
    if (!apply) {
      console.log(`  [dry-run] ${row.slug} — would register ${row.image}`);
      continue;
    }

    let picture;
    try {
      picture = await uploadPicture(fs.readFileSync(sourcePath), {
        uploadsRoot,
        database: db,
        metadata: { alt: row.image_alt, caption: row.image_caption },
      });
    } catch (err) {
      console.warn(`  [skip]  ${row.slug} — ${err.message}`);
      skipped++;
      continue;
    }
    if (!picture.width || !picture.height) {
      console.warn(`  [skip]  ${row.slug} — could not read the picture size`);
      skipped++;
      continue;
    }

    console.log(
      `  [applied] ${row.slug} — ${picture.width}x${picture.height}` +
        (picture.display_path ? ", display copy 720 px" : ", no display copy") +
        (picture.deduped ? ", already registered" : ""),
    );
    update.run({
      id: row.id,
      image: picture.image_path,
      width: picture.width,
      height: picture.height,
      display: picture.display_path,
      thumb: picture.thumb_path,
    });
    updated++;
  }

  return { candidates: rows.length, updated, skipped };
}

async function main() {
  const apply = process.argv.includes("--apply");
  console.log(
    apply
      ? "Running in APPLY mode — pictures are registered and evidence rows updated.\n"
      : "Running in DRY-RUN mode — nothing is written. Pass --apply to write.\n",
  );
  const db = require("../config");
  const { candidates, updated, skipped } = await backfillEvidenceImages(db, UPLOADS_ROOT, apply);
  console.log(`\n${candidates} candidate row(s), ${updated} updated, ${skipped} skipped.`);
}

if (require.main === module) {
  main().catch((err) => {
    console.error("backfill-evidence-images failed:", err);
    process.exit(1);
  });
}

module.exports = { backfillEvidenceImages };
