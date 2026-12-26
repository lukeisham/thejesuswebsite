// Authentication middleware and session store.
// A request with an "Authorization: Bearer" header is the owner's agent, checked
// by ./agent-key.js. Every other request needs a session cookie.
// routes/passkey.js (and routes/dev-bypass.js) call createSession() after a
// verified login and set the token as an httpOnly cookie. requireAuth checks
// that cookie on every admin request; routes/auth.js reads it for /auth/me and
// /auth/logout through readToken(). Sessions and cookie parsing are hand-written
// because a new dependency needs sign-off (SR-2) and one cookie does not need
// one.

const crypto = require("crypto");
const ERRORS = require("../lib/error-codes");
const net = require("net");
const { matchesAgentKey, isAgentAllowed, isSameNetwork } = require("./agent-key");
const { getNetworks, recordTried } = require("../models/agent-network.model");
const { sendError } = require("../lib/error-handler");
const sessionModel = require("../models/session.model");

// The one handle that manages passkeys and editors. First-run registration in
// admin/assets/js/passkey.js sends this value; if the two differ, no session
// can invite anyone. Every other handle is an editor.
const OWNER_HANDLE = "admin";
// Record saves show this name for a write made with the agent key, so
// routes/editors.js refuses it to people.
const AGENT_HANDLE = "agent";
const LOOPBACK = new Set(["127.0.0.1", "::1", "::ffff:127.0.0.1"]);
const SESSION_COOKIE = "sid";
const SESSION_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours

// Sessions are database rows, so a restart, and so every deploy, keeps the admin
// signed in. The row holds only a hash of the token, so a copy of the database
// cannot be used to sign in.
const hashToken = (token) => crypto.createHash("sha256").update(token).digest("hex");

/** Evict every session whose expiresAt has passed. */
function _evictExpired() {
  sessionModel.removeExpired(Date.now());
}

// Hourly sweep so that expired rows do not pile up. A locked or missing table
// must not stop the API: getSession() refuses an expired row in any case.
setInterval(() => {
  try {
    _evictExpired();
  } catch (error) {
    console.error("Session sweep failed:", error);
  }
}, 60 * 60 * 1000).unref();

/**
 * Mint a session for a verified user and return its opaque token. A passkey
 * sign-in passes its WebAuthn credential id, so that removing that passkey ends
 * the session. The dev bypass has no passkey and passes none.
 */
function createSession(userHandle, credentialId = null) {
  const token = crypto.randomBytes(32).toString("hex");
  const now = Date.now();
  sessionModel.create({
    tokenHash: hashToken(token),
    userHandle,
    credentialId,
    createdAt: now,
    expiresAt: now + SESSION_TTL_MS,
  });
  return token;
}

/** Look up a live session. */
function getSession(token) {
  return sessionModel.getLive(hashToken(token), Date.now()) ?? null;
}

/** Destroy a session (logout). Returns true if one existed. */
function destroySession(token) {
  return sessionModel.remove(hashToken(token));
}

/**
 * End every session of one handle. routes/editors.js calls it on removal, so a
 * removed editor cannot keep working until the session expires.
 */
function destroySessionsForHandle(handle) {
  sessionModel.removeByHandle(handle);
}

/**
 * End the sessions that one passkey opened. routes/passkey.js calls it when the
 * passkey is removed, so a lost device cannot stay signed in. The owner's other
 * devices keep their sessions.
 */
function destroySessionsForCredential(credentialId) {
  sessionModel.removeByCredential(credentialId);
}

/** Clear all sessions. Used by the test suite to isolate test files from
 * each other when they each start their own test server. Not exported to
 * production routes — only reachable via the internal exports object. */
function clearSessions() {
  sessionModel.removeAll();
}

/**
 * Read the session token from the request's Cookie header without a parser lib.
 * The header is attacker input: decodeURIComponent throws a URIError on a stray
 * "%", so a bad value returns null and the callers answer 401. It does not
 * console.warn, because any stranger can send this header and would fill the log.
 * @param {import('express').Request} req
 * @returns {string|null} The token, or null when absent or malformed.
 */
function readToken(req) {
  const header = req.headers.cookie;
  if (!header) return null;
  const cookie = header
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${SESSION_COOKIE}=`));
  if (!cookie) return null;
  try {
    return decodeURIComponent(cookie.slice(SESSION_COOKIE.length + 1));
  } catch {
    return null;
  }
}

/**
 * Express guard for admin-only routes. Attaches `req.user` on success and answers
 * 401 otherwise (JS-2: fail loudly — never let an unauthenticated request through).
 * Sets Cache-Control: no-store on every response because authenticated content
 * must never be served from a shared cache.
 */
function requireAuth(req, res, next) {
  res.setHeader("Cache-Control", "no-store");
  if (req.headers.authorization?.startsWith("Bearer ")) return requireAgentKey(req, res, next);
  const token = readToken(req);
  if (!token) return sendError(res, ERRORS.MISSING_AUTH_TOKEN);
  const session = getSession(token);
  if (!session) return sendError(res, ERRORS.EXPIRED_SESSION);
  req.user = { handle: session.userHandle };
  next();
}

function requireAgentKey(req, res, next) {
  if (!matchesAgentKey(req.headers.authorization)) return sendError(res, ERRORS.INVALID_AGENT_KEY);
  // req.ip comes from a header that nginx sets. A connection that does not
  // come from this machine skipped nginx, so its header can say anything.
  if (!LOOPBACK.has(req.socket.remoteAddress)) return sendError(res, ERRORS.AGENT_NETWORK_REFUSED);
  const address = req.ip.replace(/^::ffff:/, "");
  const family = net.isIP(address);
  if (!isSameNetwork(getNetworks().find((row) => row.family === family)?.allowed, address)) {
    recordTried(family, address);
    return sendError(res, ERRORS.AGENT_NETWORK_REFUSED, { address });
  }
  // baseUrl is the mount point, which req.path leaves out.
  if (!isAgentAllowed(req.method, req.baseUrl + req.path)) return sendError(res, ERRORS.AGENT_ROUTE_REFUSED);
  req.user = { handle: AGENT_HANDLE };
  next();
}

/** requireAuth, then 403 unless the session is the owner's. */
function requireOwner(req, res, next) {
  requireAuth(req, res, () => {
    if (req.user.handle !== OWNER_HANDLE) return sendError(res, ERRORS.OWNER_ONLY);
    next();
  });
}

// The default export is the guard itself, so routes can write
// `const requireAuth = require('../middleware/auth')`. Session helpers used by
// the auth/passkey routes hang off it.
module.exports = requireAuth;
module.exports.requireOwner = requireOwner;
module.exports.OWNER_HANDLE = OWNER_HANDLE;
module.exports.AGENT_HANDLE = AGENT_HANDLE;
module.exports.destroySessionsForHandle = destroySessionsForHandle;
module.exports.destroySessionsForCredential = destroySessionsForCredential;
module.exports.createSession = createSession;
module.exports.getSession = getSession;
module.exports.destroySession = destroySession;
module.exports.clearSessions = clearSessions;
module.exports.readToken = readToken;
module.exports._evictExpired = _evictExpired;
module.exports.SESSION_COOKIE = SESSION_COOKIE;
module.exports.SESSION_TTL_MS = SESSION_TTL_MS;
