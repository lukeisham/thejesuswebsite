// Credential data access — all SQL for the `credentials` table lives here.
// Stores WebAuthn / passkey public-key credentials used for admin sign-in.
// Functions are synchronous (better-sqlite3) and return plain objects/arrays.
// No HTTP concerns in this file: no req, no res, no status codes.

const db = require("../config");
const { pickWritable } = require("./model-helpers");

// Named columns, not SELECT * (api-routes.md Invariants row 3). A new column in
// database/schema.sql reaches a response only after it is added here.
const ALL_COLUMNS = "id, credential_id, public_key, user_handle, sign_count, last_used_at, created_at, updated_at";

// A credential is written once at registration; only `sign_count` changes after.
const WRITABLE_COLUMNS = [
  "credential_id",
  "public_key",
  "user_handle",
  "sign_count",
];

/** Single credential by its WebAuthn credential id, or undefined if unknown. */
function getByCredentialId(credentialId) {
  return db
    .prepare("SELECT " + ALL_COLUMNS + " FROM credentials WHERE credential_id = ?")
    .get(credentialId);
}

/** All credentials enrolled to a given user handle (a user may register several). */
function getByUserHandle(userHandle) {
  return db
    .prepare("SELECT " + ALL_COLUMNS + " FROM credentials WHERE user_handle = ?")
    .all(userHandle);
}

/**
 * The credentials that sign-in offers to the browser, most recently used first.
 * The browser does not know who is signing in, so this reads every handle.
 * WebAuthn browsers reject more than 64 `allowCredentials` entries.
 */
function getForLogin() {
  return db
    .prepare(
      "SELECT " + ALL_COLUMNS + " FROM credentials ORDER BY COALESCE(last_used_at, created_at) DESC LIMIT 64",
    )
    .all();
}

/**
 * @param {string} ownerHandle
 * @returns {Array<{ user_handle: string, passkeys: number, last_used_at: string|null }>}
 *   One row for each handle other than the owner's.
 */
function listEditors(ownerHandle) {
  return db
    .prepare(
      "SELECT user_handle, COUNT(*) AS passkeys, MAX(last_used_at) AS last_used_at FROM credentials " +
        "WHERE user_handle <> ? GROUP BY user_handle ORDER BY user_handle LIMIT 100",
    )
    .all(ownerHandle);
}

/**
 * All credentials for a user handle — metadata only (never includes public_key).
 * Used by the admin credential-management UI.
 */
function getAllByUserHandle(userHandle) {
  return db
    .prepare(
      "SELECT id, credential_id, user_handle, sign_count, last_used_at FROM credentials WHERE user_handle = ?",
    )
    .all(userHandle);
}

/** Total number of credentials across all users. Used by the setup-token guard
 *  to determine if any credential has ever been enrolled (restart-proof). */
function countAll() {
  const row = db.prepare("SELECT COUNT(*) AS count FROM credentials").get();
  return row.count;
}

/** Number of credentials enrolled to a given user handle. */
function countByUserHandle(userHandle) {
  const row = db
    .prepare("SELECT COUNT(*) AS count FROM credentials WHERE user_handle = ?")
    .get(userHandle);
  return row.count;
}

/** Single credential by primary key — used right after insert. */
function getById(id) {
  return db.prepare("SELECT " + ALL_COLUMNS + " FROM credentials WHERE id = ?").get(id);
}

/** Insert a freshly-registered credential. Returns the created row. */
function create(data) {
  const row = pickWritable(data, WRITABLE_COLUMNS);

  const columns = Object.keys(row);
  const placeholders = columns.map((column) => `@${column}`);

  const result = db
    .prepare(
      `INSERT INTO credentials (${columns.join(", ")}) VALUES (${placeholders.join(", ")})`,
    )
    .run(row);

  return getById(result.lastInsertRowid);
}

/**
 * Persist the authenticator's signature counter after a successful assertion.
 * The caller checks that the new value advanced before calling this — a counter
 * that fails to move can indicate a cloned authenticator (JS-2: don't trust input).
 */
function updateSignCount(credentialId, signCount) {
  const result = db
    .prepare(
      "UPDATE credentials SET sign_count = ?, last_used_at = datetime('now') WHERE credential_id = ?",
    )
    .run(signCount, credentialId);
  return result.changes > 0;
}

/** Delete a credential by its WebAuthn id. Returns true if a row was removed. */
function remove(credentialId) {
  const result = db
    .prepare("DELETE FROM credentials WHERE credential_id = ?")
    .run(credentialId);
  return result.changes > 0;
}

/** Delete every credential of one handle. Returns true if a row was removed. */
function removeByUserHandle(userHandle) {
  return db.prepare("DELETE FROM credentials WHERE user_handle = ?").run(userHandle).changes > 0;
}

module.exports = {
  getByCredentialId,
  getByUserHandle,
  getForLogin,
  listEditors,
  removeByUserHandle,
  getAllByUserHandle,
  countAll,
  countByUserHandle,
  getById,
  create,
  updateSignCount,
  remove,
};
