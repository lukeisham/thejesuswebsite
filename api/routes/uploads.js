// Image upload route — the single boundary where untrusted file bytes enter
// the system. Uses base64 JSON + magic-byte sniffing rather than multer (SR-2).
//
// Each upload writes up to three files into public/uploads/: the main file
// (lib/image-standardize.js), an 80 px thumbnail and a 720 px display copy
// (lib/image-display-copy.js). Admin.uploadImage (admin/assets/js/admin.js)
// reads the response keys, and the editors save them on the record. See
// setup/ARCHITECTURE/image-display.md.

const express = require("express");
const path = require("path");
const crypto = require("crypto");
const requireAuth = require("../middleware/auth");
const { safeMkdir, safeWriteFile } = require("../lib/io-guard");
const ERRORS = require("../lib/error-codes");
const { sendError } = require("../lib/error-handler");
const { standardizeImage } = require("../lib/image-standardize");
const { createDisplayCopy } = require("../lib/image-display-copy");

// Sharp is optional at runtime (SR-2/JS-2): if it's missing or a resize
// throws, the upload still succeeds with the full-size image and
// thumb_path and display_path are null — never fail an upload over a derived copy.
let sharp;
try {
  sharp = require("sharp");
} catch {
  sharp = null;
}

const THUMBNAIL_WIDTH = 80;

const router = express.Router();

// server.js mounts this router before its 1 MB JSON parser; mounted after it,
// that parser rejects a larger upload before this limit applies. Base64 makes
// the body about a third larger than the file.
router.use(express.json({ limit: "8mb" }));

// ── Magic byte whitelist ──────────────────────────────────────────────────────
// Only these bytes decide the extension, never the client's filename or
// Content-Type: nginx serves public/uploads/ from our own origin, so a script
// stored there would pass the content security policy (security.md).

const MAGIC = [
  { bytes: Buffer.from([0xff, 0xd8, 0xff]), ext: "jpg" },
  { bytes: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), ext: "png" },
  { bytes: Buffer.from([0x47, 0x49, 0x46, 0x38]), ext: "gif" },
];

// WEBP needs two checks, because "RIFF" alone also starts WAV and AVI files.
const RIFF = Buffer.from("RIFF");
const WEBP = Buffer.from("WEBP");

const MAX_FILE_BYTES = 5 * 1024 * 1024;

function sniffExtension(buffer) {
  for (const entry of MAGIC) {
    if (buffer.length >= entry.bytes.length && buffer.slice(0, entry.bytes.length).equals(entry.bytes)) {
      return entry.ext;
    }
  }
  if (buffer.length >= 12 && buffer.slice(0, 4).equals(RIFF) && buffer.slice(8, 12).equals(WEBP)) {
    return "webp";
  }
  return null;
}

router.post("/", requireAuth, async (req, res) => {
  try {
    const { filename, data } = req.body || {};

    if (!data || typeof data !== "string") {
      return sendError(res, ERRORS.MISSING_BODY_FIELD, { field: "data" });
    }

    let buffer;
    try {
      buffer = Buffer.from(data, "base64");
      // Buffer.from does not throw on garbage input; it can decode to nothing.
      if (buffer.length === 0 && data.length > 0) {
        throw new Error("Empty decode");
      }
    } catch {
      return sendError(res, ERRORS.INVALID_BASE64, { field: "data" });
    }

    // Measured after decoding, so the limit is on the file and not the base64 text.
    if (buffer.length > MAX_FILE_BYTES) {
      return sendError(res, ERRORS.FILE_TOO_LARGE, { maxBytes: MAX_FILE_BYTES });
    }

    const ext = sniffExtension(buffer);
    if (!ext) {
      return sendError(res, ERRORS.UNSUPPORTED_FILE_TYPE, {
        allowed: ["jpg", "png", "gif", "webp"],
      });
    }

    // Best-effort (JS-2): on a Sharp failure the original bytes come back, and
    // the thumbnail and display copy below are made from whatever this returns.
    const standardizedResult = await standardizeImage(buffer, ext);
    buffer = standardizedResult.buffer;

    // A new name for every upload: uploads are cached as immutable.
    const now = new Date();
    const year = String(now.getFullYear());
    const month = String(now.getMonth() + 1).padStart(2, "0");
    const uuid = crypto.randomUUID();
    const destName = `${uuid}.${ext}`;

    const uploadsRoot = path.join(__dirname, "..", "..", "public", "uploads");
    const destDir = path.join(uploadsRoot, year, month);
    const destPath = path.join(destDir, destName);

    const mkdirResult = safeMkdir(destDir);
    if (!mkdirResult.ok) {
      return sendError(res, ERRORS.DIRECTORY_CREATION_FAILURE);
    }

    const writeResult = safeWriteFile(destPath, buffer);
    if (!writeResult.ok) {
      return sendError(res, ERRORS.FILE_WRITE_FAILURE);
    }

    const imagePath = `/uploads/${year}/${month}/${destName}`;

    let thumbPath = null;
    if (sharp) {
      try {
        const thumbName = `${uuid}_thumb.${ext}`;
        const thumbDestPath = path.join(destDir, thumbName);
        await sharp(buffer).resize(THUMBNAIL_WIDTH).toFile(thumbDestPath);
        thumbPath = `/uploads/${year}/${month}/${thumbName}`;
      } catch (err) {
        console.warn("Thumbnail generation failed:", err.message);
        thumbPath = null;
      }
    }

    // evidence-detail.js falls back to the main file when this is null.
    let displayPath = null;
    const displayCopy = await createDisplayCopy(buffer, ext);
    if (displayCopy) {
      const displayName = `${uuid}_720.${ext}`;
      const displayWrite = safeWriteFile(path.join(destDir, displayName), displayCopy.buffer);
      if (displayWrite.ok) {
        displayPath = `/uploads/${year}/${month}/${displayName}`;
      } else {
        console.warn("Display copy write failed for", displayName);
      }
    }

    res.status(201).json({
      image_path: imagePath,
      thumb_path: thumbPath,
      display_path: displayPath,
      width: standardizedResult.width,
      height: standardizedResult.height,
    });
  } catch (error) {
    console.error("POST /uploads failed:", error);
    sendError(res, ERRORS.FILE_WRITE_FAILURE);
  }
});

module.exports = router;
