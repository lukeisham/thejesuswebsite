// The one picture upload pipeline. Every door — editor insert, paste,
// drag-and-drop, thumbnail field, Pictures page, maps, settings and the
// evidence backfill — calls uploadPicture(), so validation, deduplication,
// derivatives and registration cannot drift between editors. It holds no
// SQL of its own (the picture model does) and sends no HTTP response (the
// route does).

const crypto = require("crypto");
const db = require("../config");
const ERRORS = require("./error-codes");
const pictureModel = require("../models/picture.model");
const { parseDetails } = require("./picture-details");
const { intakeImage, removeStoredImage } = require("./image-intake");

const MAX_FILE_BYTES = 5 * 1024 * 1024;

function refusal(errorDef, context = {}) {
  const error = new Error(errorDef.message);
  error.code = errorDef.code;
  error.errorDef = errorDef;
  error.context = context;
  return error;
}

/** The picture reference every upload door resolves. */
function pictureReference(row, deduped) {
  return {
    id: row.id,
    image_path: row.image_path,
    thumb_path: row.thumb_path,
    display_path: row.display_path,
    width: row.width,
    height: row.height,
    alt: row.alt,
    caption: row.caption,
    credit: row.credit,
    details: parseDetails(row.details),
    is_decorative: Boolean(row.is_decorative),
    tags: row.tags,
    content_hash: row.content_hash,
    deduped,
  };
}

/**
 * Register one uploaded picture, or return the existing registration of
 * the same bytes.
 *
 * The content hash is checked before any file is written, so a repeat
 * upload writes no second copy and returns the earliest registry row for
 * that hash. A new picture is stored through the intake interface, then
 * registered in a transaction that rechecks the hash; if registration
 * fails, the files just written are removed and the caller gets an
 * error, never a silent unregistered file.
 *
 * @param {Buffer} buffer - Raw uploaded bytes.
 * @param {{metadata?: object, uploadsRoot?: string, model?: object,
 *   intake?: Function, name?: string, removeStored?: Function, database?: object}} [options]
 *   `name` is the uploaded file's name, used to name the stored files.
 *   `metadata` carries alt, caption, credit, tags and is_decorative for a
 *   new registration. The rest are test and script seams; production
 *   callers pass the buffer only.
 * @returns {Promise<{id: number, image_path: string, thumb_path: string|null,
 *   display_path: string|null, width: number|null, height: number|null,
 *   alt: string|null, caption: string|null, credit: string|null,
 *   details: object|null, is_decorative: boolean, tags: string|null, content_hash: string,
 *   deduped: boolean}>} The picture reference.
 * @throws {Error} With `.code` and `.errorDef` from the error registry.
 */
async function uploadPicture(buffer, options = {}) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw refusal(ERRORS.EMPTY_UPLOAD);
  }
  if (buffer.length > MAX_FILE_BYTES) {
    throw refusal(ERRORS.FILE_TOO_LARGE, { maxBytes: MAX_FILE_BYTES });
  }
  const metadata = options.metadata || {};
  if (metadata.is_decorative && metadata.alt) {
    throw refusal(ERRORS.INVALID_PICTURE_METADATA, { field: "alt" });
  }

  const model = options.model || pictureModel;
  const intake = options.intake || intakeImage;
  const removeStored = options.removeStored || removeStoredImage;
  const database = "database" in options ? options.database : db;
  const contentHash = crypto.createHash("sha256").update(buffer).digest("hex");

  const existing = model.findPictureByHash(contentHash, database);
  if (existing) return pictureReference(existing, true);

  const stored = await intake(buffer, {
    uploadsRoot: options.uploadsRoot,
    name: options.name,
  });
  const storedPaths = [stored.image_path, stored.thumb_path, stored.display_path];

  let row;
  try {
    const register = () => {
      const raced = model.findPictureByHash(contentHash, database);
      if (raced) return { row: raced, deduped: true };
      return {
        row: model.createPicture({
          image_path: stored.image_path,
          thumb_path: stored.thumb_path,
          display_path: stored.display_path,
          width: stored.width,
          height: stored.height,
          alt: metadata.alt ?? null,
          caption: metadata.caption ?? null,
          credit: metadata.credit ?? null,
          is_decorative: metadata.is_decorative ? 1 : 0,
          tags: metadata.tags ?? null,
          content_hash: contentHash,
        }, database),
        deduped: false,
      };
    };
    // The recheck and the insert are one transaction, so two uploads of
    // the same bytes cannot both register.
    row =
      database && typeof database.transaction === "function"
        ? database.transaction(register)()
        : register();
  } catch (error) {
    const removal = removeStored(storedPaths, { uploadsRoot: options.uploadsRoot });
    if (removal.failed.length || removal.refused.length) {
      console.error("Upload rollback could not remove every file:", removal);
    }
    if (/UNIQUE constraint failed: pictures\.image_path/.test(error.message || "")) {
      throw refusal(ERRORS.DUPLICATE_PICTURE_PATH, { image_path: stored.image_path });
    }
    console.error("Picture registration failed:", error);
    throw refusal(ERRORS.PICTURE_REGISTRY_FAILURE);
  }

  if (row.deduped) {
    // Another upload of the same bytes registered first; the copies this
    // call wrote are duplicates and go, the existing entry stays.
    removeStored(storedPaths, { uploadsRoot: options.uploadsRoot });
  }
  return pictureReference(row.row, row.deduped);
}

module.exports = { uploadPicture };
