// SQL for the `editor_invites` table. routes/editors.js creates and removes
// invites, and routes/passkey.js spends one when an invited editor registers.
// `expires_at` is an ISO 8601 string, so text order is time order.

const db = require("../config");

/**
 * Store a pending invite. It replaces an earlier invite for the same handle,
 * so only the newest link works.
 *
 * @param {{ handle: string, tokenHash: string, expiresAt: string }} invite
 * @returns {void}
 */
function create({ handle, tokenHash, expiresAt }) {
  db.transaction(() => {
    removeByHandle(handle);
    db.prepare(
      "INSERT INTO editor_invites (token_hash, user_handle, expires_at) VALUES (?, ?, ?)",
    ).run(tokenHash, handle, expiresAt);
  })();
}

/**
 * @param {string} tokenHash
 * @returns {{ user_handle: string }|undefined} The invite, unless it has expired.
 */
function getLiveByTokenHash(tokenHash) {
  return db
    .prepare("SELECT user_handle FROM editor_invites WHERE token_hash = ? AND expires_at > ?")
    .get(tokenHash, new Date().toISOString());
}

/** @returns {Array<{ user_handle: string, expires_at: string }>} Unexpired invites. */
function listLive() {
  return db
    .prepare(
      "SELECT user_handle, expires_at FROM editor_invites WHERE expires_at > ? ORDER BY user_handle LIMIT 100",
    )
    .all(new Date().toISOString());
}

/**
 * @param {string} handle
 * @returns {boolean} True when an invite was removed.
 */
function removeByHandle(handle) {
  return db.prepare("DELETE FROM editor_invites WHERE user_handle = ?").run(handle).changes > 0;
}

module.exports = { create, getLiveByTokenHash, listLive, removeByHandle };
