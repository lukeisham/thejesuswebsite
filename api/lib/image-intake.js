// File intake for uploaded pictures: untrusted bytes in, stored derivative
// files out. This is the whole of what the Pictures module may call here.
// It reads no database, knows no registry and sends no response; the
// upload service registers what this returns, and a refusal is a typed
// error the route maps to a registry error code.

const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const ERRORS = require("./error-codes");
const { safeMkdir, safeWriteFile } = require("./io-guard");
const { standardizeImage, MAIN_BOX } = require("./image-standardize");
const {
  createDisplayCopy,
  createAvifCopy,
  avifPathFor,
  DISPLAY_COPY_WIDTH,
} = require("./image-display-copy");

// Sharp is optional at runtime: if it is missing or a resize throws, the
// main file is still stored and the derivative paths are null, so an
// upload never fails over a derived copy. The registry records the nulls
// and the picture linter reports them.
let sharp;
try {
  sharp = require("sharp");
} catch {
  sharp = null;
}

// The thumbnail's shorter side: twice the 80 CSS px square list box, which
// crops with object-fit cover, so both sides must fill it on a retina screen.
// Changing it needs the rebuild in
// api/scripts/rebuild-thumbnails.js, which regenerates older thumbnails.
const THUMBNAIL_WIDTH = 160;
const DEFAULT_UPLOADS_ROOT = path.join(__dirname, "..", "..", "public", "uploads");

// The uploaded bytes are kept for later re-encoding, beside the uploads folder
// and never inside it: nginx and server.js serve that folder, and an original
// can carry camera location data. setup/scripts/backup-site.sh copies both.
const originalsRootFor = (uploadsRoot) => `${path.resolve(uploadsRoot)}-originals`;
const ORIGINAL_EXTENSIONS = ["jpg", "png", "webp"];
const MAIN_COPY = /[\\/]\d{4}[\\/]\d{2}[\\/][^\\/_]+\.(jpg|png|webp)$/;

// Only these bytes decide the extension, never the client's filename or
// Content-Type: the uploads folder is served from the site origin, so a
// script stored there would pass the content security policy. SVG and
// AVIF are refused by having no entry here.
const MAGIC = [
  { bytes: Buffer.from([0xff, 0xd8, 0xff]), ext: "jpg" },
  { bytes: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), ext: "png" },
  { bytes: Buffer.from([0x47, 0x49, 0x46, 0x38]), ext: "gif" },
];

// WEBP needs two checks, because "RIFF" alone also starts WAV and AVI files.
const RIFF = Buffer.from("RIFF");
const WEBP = Buffer.from("WEBP");

function sniffExtension(buffer) {
  for (const entry of MAGIC) {
    if (
      buffer.length >= entry.bytes.length &&
      buffer.subarray(0, entry.bytes.length).equals(entry.bytes)
    ) {
      return entry.ext;
    }
  }
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).equals(RIFF) &&
    buffer.subarray(8, 12).equals(WEBP)
  ) {
    return "webp";
  }
  return null;
}

/**
 * Thumbnail bytes cut from a stored main copy, in the main copy's format.
 * Intake and api/scripts/rebuild-thumbnails.js both call this, so a rebuilt
 * thumbnail is byte-for-byte what a new upload would get. The quality
 * settings match image-standardize.js and image-display-copy.js.
 *
 * @param {Buffer} stored - Standardised main copy bytes.
 * @param {"jpg"|"png"|"webp"} ext - Sniffed extension; the copy keeps the format.
 * @param {Function} [sharpImpl] - Sharp, or a test seam.
 * @returns {Promise<Buffer>} Rejects when Sharp cannot resize; callers record a null thumbnail.
 */
async function makeThumbnailBuffer(stored, ext, sharpImpl = sharp) {
  let pipeline = sharpImpl(stored)
    .rotate()
    .resize({
      width: THUMBNAIL_WIDTH,
      height: THUMBNAIL_WIDTH,
      fit: "outside",
      withoutEnlargement: true,
    });
  if (ext === "jpg") pipeline = pipeline.jpeg({ quality: 82, mozjpeg: true });
  else if (ext === "png") pipeline = pipeline.png({ compressionLevel: 9 });
  else if (ext === "webp") pipeline = pipeline.webp({ quality: 82 });
  return pipeline.toBuffer();
}

/** A refusal the route can map straight to its registry error. */
function refusal(errorDef, context = {}) {
  const error = new Error(errorDef.message);
  error.code = errorDef.code;
  error.errorDef = errorDef;
  error.context = context;
  return error;
}

// A missing AVIF copy is not an error: the page draws the source file instead.
async function writeAvifCopy(destDir, sourceName, upload, ext, options) {
  const avif = await createAvifCopy(upload, ext, options);
  if (avif && !safeWriteFile(path.join(destDir, avifPathFor(sourceName)), avif).ok) {
    console.warn("AVIF copy write failed for", sourceName);
  }
}

// A saved picture keeps a readable name. The random tail keeps every address
// new, which the year-long cache on uploads depends on. No "_" survives, so a
// name cannot look like a `_thumb` or `_720` copy (MAIN_COPY).
function fileStem(name) {
  const slug = String(name || "")
    .replace(/\.[a-z0-9]{1,5}$/i, "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, 60)
    .replace(/^-+|-+$/g, "");
  const uuid = crypto.randomUUID();
  return slug ? `${slug}-${uuid.slice(0, 8)}` : uuid;
}

// A failed original never fails the upload: the served copies are complete.
function keepOriginal(uploadsRoot, folder, name, buffer) {
  const dir = path.join(originalsRootFor(uploadsRoot), folder);
  if (!safeMkdir(dir).ok || !safeWriteFile(path.join(dir, name), buffer).ok) {
    console.warn("Original write failed for", name);
  }
}

// The original has the main copy's name, but its own extension when a PNG was
// stored as JPEG.
function removeOriginal(uploadsRoot, target) {
  if (!MAIN_COPY.test(target)) return;
  const stem = path.relative(uploadsRoot, target).replace(/\.\w+$/, "");
  for (const ext of ORIGINAL_EXTENSIONS) {
    fs.rmSync(path.join(originalsRootFor(uploadsRoot), `${stem}.${ext}`), { force: true });
  }
}

/**
 * Validate image bytes by magic bytes and store the standard derivatives.
 *
 * The main copy is standardised, the thumbnail's shorter side is
 * THUMBNAIL_WIDTH px and the display copy is made by image-display-copy.js, all
 * under
 * `public/uploads/<YYYY>/<MM>/` with a new file name for every store,
 * because uploads are cached as immutable and a replaced picture must
 * not keep its old address. The uploaded bytes are kept by the same name in
 * the originals folder. A GIF is stored untouched with no derivative or other
 * copies: re-encoding it would drop the animation. A derivative that
 * cannot be made is null in the result, never a failed intake.
 *
 * @param {Buffer} buffer - Raw uploaded bytes, not yet trusted.
 * @param {{name?: string, uploadsRoot?: string, now?: Date, sharp?: object|null}} [options]
 *   `name` is the uploaded file's name; the rest are test and script seams.
 * @returns {Promise<{image_path: string, thumb_path: string|null,
 *   display_path: string|null, width: number|null, height: number|null,
 *   ext: string}>}
 * @throws {Error} With `.code` and `.errorDef` from the error registry for
 *   an empty or wrong-type buffer, or a failed store.
 */
async function intakeImage(buffer, options = {}) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw refusal(ERRORS.EMPTY_UPLOAD);
  }
  const ext = sniffExtension(buffer);
  if (!ext) {
    throw refusal(ERRORS.UNSUPPORTED_FILE_TYPE, {
      allowed: ["jpg", "png", "gif", "webp"],
    });
  }

  const uploadsRoot = options.uploadsRoot || DEFAULT_UPLOADS_ROOT;
  const sharpImpl = "sharp" in options ? options.sharp : sharp;
  const standardized = await standardizeImage(buffer, ext);
  const stored = standardized.buffer;
  const storedExt = standardized.ext;

  const now = options.now || new Date();
  const year = String(now.getFullYear());
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const stem = fileStem(options.name);
  const destDir = path.join(uploadsRoot, year, month);

  if (!safeMkdir(destDir).ok) {
    throw refusal(ERRORS.DIRECTORY_CREATION_FAILURE);
  }
  const mainName = `${stem}.${storedExt}`;
  if (!safeWriteFile(path.join(destDir, mainName), stored).ok) {
    throw refusal(ERRORS.FILE_WRITE_FAILURE);
  }
  const imagePath = `/uploads/${year}/${month}/${mainName}`;

  let thumbPath = null;
  if (sharpImpl && ext !== "gif") {
    try {
      const thumbName = `${stem}_thumb.${storedExt}`;
      const thumb = await makeThumbnailBuffer(stored, storedExt, sharpImpl);
      if (safeWriteFile(path.join(destDir, thumbName), thumb).ok) {
        thumbPath = `/uploads/${year}/${month}/${thumbName}`;
      } else {
        console.warn("Thumbnail write failed for", thumbName);
      }
    } catch (err) {
      console.warn("Thumbnail generation failed:", err.message);
    }
  }

  let displayPath = null;
  const displayCopy = await createDisplayCopy(stored, storedExt);
  if (displayCopy) {
    const displayName = `${stem}_720.${storedExt}`;
    if (safeWriteFile(path.join(destDir, displayName), displayCopy.buffer).ok) {
      displayPath = `/uploads/${year}/${month}/${displayName}`;
    } else {
      console.warn("Display copy write failed for", displayName);
    }
  }

  if (ext !== "gif") keepOriginal(uploadsRoot, path.join(year, month), `${stem}.${ext}`, buffer);
  await writeAvifCopy(destDir, mainName, buffer, storedExt, {
    resize: MAIN_BOX,
    smallerThan: stored,
  });
  if (displayPath) {
    await writeAvifCopy(destDir, `${stem}_720.${storedExt}`, buffer, storedExt, {
      resize: { width: DISPLAY_COPY_WIDTH },
      smallerThan: displayCopy.buffer,
    });
  }

  return {
    image_path: imagePath,
    thumb_path: thumbPath,
    display_path: displayPath,
    width: standardized.width,
    height: standardized.height,
    ext: storedExt,
  };
}

/**
 * Remove stored picture files: rollback after a failed registration, a
 * guarded delete, and orphan cleanup. A main copy takes its original with it. Only paths under `public/uploads/`
 * are touched; anything else is refused and reported, never followed.
 * A file that is already gone is reported as missing, not a failure, so
 * a second cleanup run changes nothing.
 *
 * @param {Array<string|null>} paths - Stored `/uploads/...` paths.
 * @param {{uploadsRoot?: string}} [options] - Test and script seam.
 * @returns {{removed: string[], missing: string[], refused: string[],
 *   failed: Array<{path: string, reason: string}>}}
 */
function removeStoredImage(paths, options = {}) {
  const uploadsRoot = path.resolve(options.uploadsRoot || DEFAULT_UPLOADS_ROOT);
  const result = { removed: [], missing: [], refused: [], failed: [] };
  for (const storedPath of paths || []) {
    if (!storedPath) continue;
    if (typeof storedPath !== "string" || !storedPath.startsWith("/uploads/")) {
      result.refused.push(String(storedPath));
      continue;
    }
    const relative = storedPath.slice("/uploads/".length).split(/[?#]/)[0];
    const target = path.resolve(uploadsRoot, relative);
    if (target !== uploadsRoot && !target.startsWith(uploadsRoot + path.sep)) {
      result.refused.push(storedPath);
      continue;
    }
    try {
      fs.unlinkSync(target);
      result.removed.push(storedPath);
      // The AVIF copy and the original have no registry row, so they leave
      // with their source.
      removeOriginal(uploadsRoot, target);
      if (avifPathFor(target) !== target) fs.rmSync(avifPathFor(target), { force: true });
    } catch (err) {
      if (err.code === "ENOENT") result.missing.push(storedPath);
      else result.failed.push({ path: storedPath, reason: err.message });
    }
  }
  return result;
}

module.exports = {
  intakeImage,
  removeStoredImage,
  makeThumbnailBuffer,
  THUMBNAIL_WIDTH,
};
