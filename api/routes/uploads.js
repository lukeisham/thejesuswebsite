// POST /uploads — the adapter every upload door posts to. It reads the
// raw binary body and hands the bytes to the one upload pipeline in
// lib/picture-upload-service.js, which validates, deduplicates, stores
// the derivatives and registers the picture. The `name` query parameter
// only names the stored files; neither it nor the declared content type
// types them: the pipeline does that by the first bytes, so a JSON body is refused there as an unsupported
// file type. Mounted in server.js before the global JSON parser, because
// that parser's limit would refuse a picture this route accepts.

const express = require("express");
const requireAuth = require("../middleware/auth");
const ERRORS = require("../lib/error-codes");
const { sendError } = require("../lib/error-handler");
const { uploadPicture } = require("../lib/picture-upload-service");

const MAX_FILE_BYTES = 5 * 1024 * 1024;

const router = express.Router();

/**
 * Read a request body with a hard cap on what is kept. Bytes past the cap
 * are counted and discarded as they arrive, so the limit holds while
 * streaming and an oversize body is never buffered whole.
 *
 * @param {import('express').Request} req
 * @param {number} cap - Largest body to keep, in bytes.
 * @returns {Promise<{buffer: Buffer, total: number}>}
 */
function readBody(req, cap) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let kept = 0;
    let total = 0;
    req.on("data", (chunk) => {
      total += chunk.length;
      if (kept < cap) {
        const slice = chunk.subarray(0, cap - kept);
        chunks.push(slice);
        kept += slice.length;
      }
    });
    req.on("end", () => resolve({ buffer: Buffer.concat(chunks), total }));
    req.on("error", reject);
  });
}

router.post("/", requireAuth, async (req, res) => {
  try {
    const { buffer, total } = await readBody(req, MAX_FILE_BYTES);
    if (total > MAX_FILE_BYTES) {
      return sendError(res, ERRORS.FILE_TOO_LARGE, { maxBytes: MAX_FILE_BYTES });
    }

    const name = typeof req.query.name === "string" ? req.query.name : "";
    const picture = await uploadPicture(buffer, { name });
    res.status(201).json(picture);
  } catch (error) {
    if (error && error.errorDef) {
      return sendError(res, error.errorDef, error.context || {});
    }
    console.error("POST /uploads failed:", error);
    sendError(res, ERRORS.PICTURE_REGISTRY_FAILURE);
  }
});

module.exports = router;
