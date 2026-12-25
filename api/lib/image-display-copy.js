// Smaller copies of an uploaded picture: the 720 px display copy, so small
// screens download less than the storage copy, and an AVIF copy beside
// either one, which the evidence page draws in its place.
//
// Called by lib/image-intake.js for every stored picture.
// An AVIF copy has the name of its source with the extension changed, and no
// database column: models/evidence.model.js, services/page-generator.js and
// scripts/check-pictures.js find it by that name.
// frontend/assets/js/evidence-detail.js repeats DISPLAY_COPY_WIDTH
// as the `720w` descriptor of the primary picture's srcset: change one, change both.
//
// Sharp is optional at runtime (SR-2/JS-2), as in image-standardize.js: on any
// failure the caller gets null and the page falls back to the storage copy.

const fs = require("fs");
const path = require("path");

let sharp;
try {
  sharp = require("sharp");
} catch {
  sharp = null;
}

const DISPLAY_COPY_WIDTH = 720;
const AVIF_QUALITY = 60;
const UPLOADS_ROOT = path.join(__dirname, "..", "..", "public", "uploads");

/**
 * @param {string} storedPath - A stored `/uploads/...` path.
 * @returns {string} The path the AVIF copy of that file has.
 */
function avifPathFor(storedPath) {
  return storedPath.replace(/\.(jpe?g|png|webp)$/i, ".avif");
}

/**
 * @param {string|null|undefined} storedPath - A stored picture path or URL.
 * @param {string} [uploadsRoot] - Test seam.
 * @returns {string|null} The AVIF copy's path, or null when no copy is on disk.
 */
function existingAvifPath(storedPath, uploadsRoot = UPLOADS_ROOT) {
  if (typeof storedPath !== "string" || !storedPath.startsWith("/uploads/")) return null;
  const avif = avifPathFor(storedPath);
  if (avif === storedPath) return null;
  return fs.existsSync(path.join(uploadsRoot, avif.slice("/uploads/".length))) ? avif : null;
}

/**
 * Intake passes the uploaded bytes and the resize of the copy this one stands
 * in for, so the picture is compressed once, not twice.
 * api/scripts/create-avif-copies.js has only the stored copy and passes that.
 *
 * @param {Buffer} buffer - Bytes to encode.
 * @param {"jpg"|"png"|"gif"|"webp"} ext - Extension of the stored copy.
 * @param {{resize?: object, smallerThan?: Buffer}} [options] - Sharp resize
 *   options, and the stored copy the AVIF must beat (default: `buffer`).
 * @returns {Promise<Buffer|null>} Null for a GIF (re-encoding drops animation),
 *   when the AVIF would not be smaller, and when Sharp fails.
 */
async function createAvifCopy(buffer, ext, { resize, smallerThan = buffer } = {}) {
  if (!sharp || ext === "gif") return null;
  try {
    let pipeline = sharp(buffer).rotate();
    if (resize) pipeline = pipeline.resize(resize);
    const avif = await pipeline.avif({ quality: AVIF_QUALITY }).toBuffer();
    return avif.length < smallerThan.length ? avif : null;
  } catch (err) {
    console.warn("AVIF copy generation failed:", err.message);
    return null;
  }
}

/**
 * Resize an already standardised image to the display width.
 *
 * Returns null for a GIF (re-encoding drops animation), for an image that is
 * already 720 px wide or less (a copy would add nothing), and when Sharp fails.
 *
 * @param {Buffer} buffer - Standardised image bytes (EXIF rotation already applied).
 * @param {"jpg"|"png"|"gif"|"webp"} ext - Sniffed extension; the copy keeps the format.
 * @returns {Promise<{buffer: Buffer, width: number, height: number}|null>}
 */
async function createDisplayCopy(buffer, ext) {
  if (!sharp || ext === "gif") return null;

  try {
    const { width } = await sharp(buffer).metadata();
    if (!width || width <= DISPLAY_COPY_WIDTH) return null;

    let pipeline = sharp(buffer).resize({ width: DISPLAY_COPY_WIDTH, withoutEnlargement: true });
    if (ext === "jpg") pipeline = pipeline.jpeg({ quality: 82, mozjpeg: true });
    else if (ext === "png") pipeline = pipeline.png({ compressionLevel: 9 });
    else if (ext === "webp") pipeline = pipeline.webp({ quality: 82 });

    const { data, info } = await pipeline.toBuffer({ resolveWithObject: true });
    return { buffer: data, width: info.width, height: info.height };
  } catch (err) {
    console.warn("Display copy generation failed:", err.message);
    return null;
  }
}

module.exports = {
  createDisplayCopy,
  createAvifCopy,
  avifPathFor,
  existingAvifPath,
  DISPLAY_COPY_WIDTH,
};
