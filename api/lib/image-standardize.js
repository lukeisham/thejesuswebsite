// The stored main copy of an upload: fitted inside a 1440x1440 box with EXIF
// rotation baked in, so no camera-resolution file is served. The box is twice
// the 720px figure column (Style Guide §8), and as tall as it is wide because a
// portrait on a phone is drawn at the column's full width.
//
// Called by lib/image-intake.js for every stored picture. MAIN_BOX is also the
// resize it gives the AVIF copy, which is cut from the upload itself and must
// have the same pixels as the main copy. Sharp is optional at runtime: if it is
// missing or a resize throws, the caller gets the original buffer back.

let sharp;
try {
  sharp = require("sharp");
} catch {
  sharp = null;
}

const TARGET_WIDTH = 1440;
const TARGET_HEIGHT = 1440;
const MAIN_BOX = {
  width: TARGET_WIDTH,
  height: TARGET_HEIGHT,
  fit: "inside",
  withoutEnlargement: true,
};
// A photograph or painting saved as PNG is many times the size of its JPEG.
// Drawings and diagrams compress well as PNG, so only a large gain converts.
const PNG_TO_JPEG_MAX_RATIO = 0.25;

/**
 * @param {Buffer} png - A resized PNG.
 * @returns {Promise<Buffer|null>} A JPEG to store in its place, or null when
 *   the PNG has transparency or a JPEG would not be far smaller.
 */
async function jpegForPng(png) {
  if (!(await sharp(png).stats()).isOpaque) return null;
  const jpeg = await sharp(png)
    .removeAlpha()
    .jpeg({ quality: 85, mozjpeg: true })
    .toBuffer();
  return jpeg.length < png.length * PNG_TO_JPEG_MAX_RATIO ? jpeg : null;
}

/**
 * Standardise an uploaded image buffer to the site's storage bounding box.
 *
 * - `.rotate()` runs before the resize, so a phone portrait is never stored
 *   sideways and the reported dimensions are correct.
 * - A smaller original is never enlarged, so no pixels are invented.
 * - The format is kept, except for a PNG that jpegForPng() replaces; the
 *   returned `ext` names the format of the returned bytes. A GIF is returned
 *   untouched, because re-encoding drops its animation.
 * - Any Sharp failure is swallowed: `console.warn` + the original buffer
 *   comes back with `standardized: false`, so an upload never fails over
 *   this step (JS-2), mirroring the thumbnail and display copies.
 *
 * @param {Buffer} buffer - Raw image bytes (already magic-byte sniffed).
 * @param {"jpg"|"png"|"gif"|"webp"} ext - Sniffed extension.
 * @returns {Promise<{buffer: Buffer, ext: string, width: number|null, height: number|null, standardized: boolean}>}
 */
async function standardizeImage(buffer, ext) {
  if (!sharp) {
    return { buffer, ext, width: null, height: null, standardized: false };
  }

  if (ext === "gif") {
    try {
      const metadata = await sharp(buffer).metadata();
      return {
        buffer,
        ext,
        width: metadata.width ?? null,
        height: metadata.height ?? null,
        standardized: false,
      };
    } catch (err) {
      console.warn("Image standardisation (gif metadata) failed:", err.message);
      return { buffer, ext, width: null, height: null, standardized: false };
    }
  }

  try {
    let pipeline = sharp(buffer).rotate().resize(MAIN_BOX);

    if (ext === "jpg" || ext === "jpeg") {
      pipeline = pipeline.jpeg({ quality: 82, mozjpeg: true });
    } else if (ext === "png") {
      pipeline = pipeline.png({ compressionLevel: 9 });
    } else if (ext === "webp") {
      pipeline = pipeline.webp({ quality: 82 });
    }

    const { data, info } = await pipeline.toBuffer({ resolveWithObject: true });
    const jpeg = ext === "png" ? await jpegForPng(data) : null;
    return {
      buffer: jpeg || data,
      ext: jpeg ? "jpg" : ext,
      width: info.width,
      height: info.height,
      standardized: true,
    };
  } catch (err) {
    console.warn("Image standardisation failed:", err.message);
    return { buffer, ext, width: null, height: null, standardized: false };
  }
}

module.exports = { standardizeImage, MAIN_BOX };
