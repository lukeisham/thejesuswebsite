// Owner-only routes for the people who can sign in beside the owner. An invite
// is spent in routes/passkey.js (/passkey/invite/*), which holds the WebAuthn
// ceremony. admin/assets/js/admin-editors.js is the one caller.

const express = require("express");
const crypto = require("crypto");
const auth = require("../middleware/auth");
const credentialModel = require("../models/credential.model");
const inviteModel = require("../models/editor-invite.model");
const { validateHandle, hashInviteToken } = require("./passkey");
const ERRORS = require("../lib/error-codes");
const { sendError } = require("../lib/error-handler");

const router = express.Router();
const INVITE_TTL_MS = 1000 * 60 * 60 * 48; // 48 hours

/** validateHandle throws errors that carry their registry entry. */
function sendFailure(res, route, error) {
  console.error(`${route} failed:`, error);
  if (error.errorDef) return sendError(res, error.errorDef, error.context || {});
  sendError(res, ERRORS.SQL_QUERY_FAILURE);
}

// GET /editors — editors who have a passkey, and the invites still open.
router.get("/", auth.requireOwner, (req, res) => {
  try {
    res.json({
      editors: credentialModel.listEditors(auth.OWNER_HANDLE).map((row) => ({
        handle: row.user_handle,
        passkeys: row.passkeys,
        lastUsedAt: row.last_used_at,
      })),
      invites: inviteModel.listLive().map((row) => ({
        handle: row.user_handle,
        expiresAt: row.expires_at,
      })),
    });
  } catch (error) {
    sendFailure(res, "GET /editors", error);
  }
});

// POST /editors/invites — make a one-time link token for { handle }. This
// response is the only place the token appears.
router.post("/invites", auth.requireOwner, (req, res) => {
  try {
    const handle = validateHandle(req.body.handle || "");
    // A handle that already has a passkey would give the new person that identity.
    if (handle === auth.OWNER_HANDLE || handle === auth.AGENT_HANDLE || credentialModel.countByUserHandle(handle) > 0) {
      return sendError(res, ERRORS.HANDLE_TAKEN, { field: "handle" });
    }
    const token = crypto.randomBytes(32).toString("base64url");
    const expiresAt = new Date(Date.now() + INVITE_TTL_MS).toISOString();
    inviteModel.create({ handle, tokenHash: hashInviteToken(token), expiresAt });
    res.status(201).json({ handle, token, expiresAt });
  } catch (error) {
    sendFailure(res, "POST /editors/invites", error);
  }
});

// DELETE /editors/:handle — remove a person: passkeys, open invite and sessions.
router.delete("/:handle", auth.requireOwner, (req, res) => {
  try {
    const handle = validateHandle(req.params.handle);
    if (handle === auth.OWNER_HANDLE) {
      return sendError(res, ERRORS.HANDLE_TAKEN, { field: "handle" });
    }
    const hadPasskey = credentialModel.removeByUserHandle(handle);
    const hadInvite = inviteModel.removeByHandle(handle);
    auth.destroySessionsForHandle(handle);
    if (!hadPasskey && !hadInvite) {
      return sendError(res, ERRORS.SQL_RECORD_NOT_FOUND, { entity: "editor" });
    }
    res.status(204).end();
  } catch (error) {
    sendFailure(res, "DELETE /editors/:handle", error);
  }
});

module.exports = router;
