// POST /uploads — the adapter every upload door posts to. It reads the
// raw binary body and hands the bytes to the one upload pipeline in
// lib/picture-upload-service.js, which validates, deduplicates, stores
// the derivatives and registers the picture. The filename and the
// declared content type are never trusted: the pipeline types the file
// by its first bytes.
//
// The base64 JSON body the older admin client sends is still accepted
// until every caller is on the binary path; both shapes resolve the same
// picture reference. Mounted in server.js before the global JSON parser,
// because that parser's limit would refuse a picture this route accepts.

const express = require("express");
const requireAuth = require("../middleware/auth");
const ERRORS = require("../lib/error-codes");
const { sendError } = require("../lib/error-handler");
const { uploadPicture } = require("../lib/picture-upload-service");

const MAX_FILE_BYTES = 5 * 1024 * 1024;
// Base64 inflates the file by about a third, plus the JSON around it.
const MAX_JSON_BYTES = 8 * 1024 * 1024;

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

/** The file bytes in a legacy base64 JSON body, or a registry refusal. */
function decodeBase64Body(buffer) {
  let body;
  try {
    body = JSON.parse(buffer.toString("utf8"));
  } catch {
    return { error: ERRORS.INVALID_JSON, context: {} };
  }
  const { data } = body || {};
  if (!data || typeof data !== "string") {
    return { error: ERRORS.MISSING_BODY_FIELD, context: { field: "data" } };
  }
  const decoded = Buffer.from(data, "base64");
  // Buffer.from does not throw on garbage input; it can decode to nothing.
  if (decoded.length === 0 && data.length > 0) {
    return { error: ERRORS.INVALID_BASE64, context: { field: "data" } };
  }
  return { buffer: decoded };
}

router.post("/", requireAuth, async (req, res) => {
  try {
    const isJson = /application\/json/i.test(req.headers["content-type"] || "");
    const { buffer, total } = await readBody(
      req,
      isJson ? MAX_JSON_BYTES : MAX_FILE_BYTES,
    );
    if (total > (isJson ? MAX_JSON_BYTES : MAX_FILE_BYTES)) {
      return sendError(res, ERRORS.FILE_TOO_LARGE, { maxBytes: MAX_FILE_BYTES });
    }

    let fileBytes = buffer;
    if (isJson) {
      const decoded = decodeBase64Body(buffer);
      if (decoded.error) return sendError(res, decoded.error, decoded.context);
      fileBytes = decoded.buffer;
      if (fileBytes.length > MAX_FILE_BYTES) {
        return sendError(res, ERRORS.FILE_TOO_LARGE, { maxBytes: MAX_FILE_BYTES });
      }
    }

    const picture = await uploadPicture(fileBytes);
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
