// SQL for the `admin_sessions` table. Only middleware/auth.js calls it: it
// hashes each token and sets the expiry, so no raw token reaches this file.
// Sessions are rows so that a restart, which every deploy does, keeps the admin
// signed in. api/scripts/reset-credentials.js empties the table with its own SQL.
// Times are epoch milliseconds.

// The database is opened on first use, not on load: the sign-in gate is loaded by
// code that never reads a session, which must not open the database file.
const statements = new Map();

function prepared(sql) {
  if (!statements.has(sql)) {
    const db = require("../config");
    statements.set(sql, db.prepare(sql));
  }
  return statements.get(sql);
}

/**
 * @param {{ tokenHash: string, userHandle: string, credentialId: string|null,
 *   createdAt: number, expiresAt: number }} session
 * @returns {void}
 */
function create(session) {
  prepared(
    `INSERT INTO admin_sessions (token_hash, user_handle, credential_id, created_at, expires_at)
     VALUES (@tokenHash, @userHandle, @credentialId, @createdAt, @expiresAt)`,
  ).run(session);
}

/**
 * @param {string} tokenHash
 * @param {number} now
 * @returns {{ userHandle: string, credentialId: string|null, createdAt: number,
 *   expiresAt: number }|undefined} The session, unless it has expired.
 */
function getLive(tokenHash, now) {
  return prepared(
    `SELECT user_handle AS userHandle, credential_id AS credentialId,
            created_at AS createdAt, expires_at AS expiresAt
     FROM admin_sessions WHERE token_hash = ? AND expires_at >= ?`,
  ).get(tokenHash, now);
}

/**
 * @param {string} tokenHash
 * @returns {boolean} True when a session was removed.
 */
function remove(tokenHash) {
  return prepared("DELETE FROM admin_sessions WHERE token_hash = ?").run(tokenHash).changes > 0;
}

/** @param {string} userHandle @returns {void} */
function removeByHandle(userHandle) {
  prepared("DELETE FROM admin_sessions WHERE user_handle = ?").run(userHandle);
}

/** @param {string} credentialId @returns {void} */
function removeByCredential(credentialId) {
  prepared("DELETE FROM admin_sessions WHERE credential_id = ?").run(credentialId);
}

/** @param {number} now @returns {void} */
function removeExpired(now) {
  prepared("DELETE FROM admin_sessions WHERE expires_at < ?").run(now);
}

/** @returns {void} */
function removeAll() {
  prepared("DELETE FROM admin_sessions").run();
}

module.exports = { create, getLive, remove, removeByHandle, removeByCredential, removeExpired, removeAll };
