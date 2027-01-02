// The owner's own agent signs in with a key instead of a passkey.
// middleware/auth.js calls both functions, and api/scripts/agent.js sends the
// key. The key is AGENT_KEY in .env; removing it there closes this way in.
//
// The key alone is not enough: middleware/auth.js also needs the caller to be on
// a network that the owner allowed (models/agent-network.model.js). This file
// reads no database, so that the guide tests can load it.
//
// The routes are an allow-list, so that a new write route stays closed to the
// key until someone adds it here. A leaked key can then never delete a record
// or change who can sign in.

const crypto = require("crypto");
const net = require("net");

const MIN_KEY_CHARS = 32;

const RECORD_TYPES = [
  "evidence", "essays", "responses", "historiography", "blog-posts", "news-articles",
  "popular-challenges", "academic-challenges", "collections", "identifiers", "sources",
  "resources", "sites", "witnesses", "apologetics", "world-events", "manuscripts", "maps", "map-labels",
  "wikipedia", "timeline-data",
].join("|");

const ALLOWED_WRITES = {
  POST: [
    new RegExp(`^/(${RECORD_TYPES})$`),
    /^\/(uploads|arbor|resources\/reorder|evidence\/batch|timeline-data\/batch)$/,
    /^\/collections\/\d+\/(evidence|witnesses|apologetics|world-events)(\/reorder)?$/,
    /^\/publish\/[a-z-]+\/\d+$/,
  ],
  PUT: [
    new RegExp(`^/(${RECORD_TYPES})/\\d+$`),
    /^\/(pictures|arbor|arbor\/nodes|maps\/places)\/\d+$/,
  ],
  // Unpublishing returns a record to draft and removes nothing.
  DELETE: [/^\/publish\/[a-z-]+\/\d+$/],
};

// Hashes are compared, because timingSafeEqual needs inputs of one length.
const digest = (value) => crypto.createHash("sha256").update(value).digest();

/**
 * @param {string} header - The Authorization header, starting "Bearer ".
 * @returns {boolean} True only when AGENT_KEY is long enough and the header holds it.
 */
function matchesAgentKey(header) {
  const key = process.env.AGENT_KEY ?? "";
  if (key.length < MIN_KEY_CHARS) return false;
  return crypto.timingSafeEqual(digest(header), digest(`Bearer ${key}`));
}

/**
 * Reading is open here, because requireOwner still guards the owner's routes.
 *
 * @param {string} method
 * @param {string} path - The full route path, without the query.
 * @returns {boolean}
 */
function isAgentAllowed(method, path) {
  if (method === "GET" || method === "HEAD") return true;
  const trimmed = path.replace(/(?<=.)\/$/, "");
  return (ALLOWED_WRITES[method] ?? []).some((pattern) => pattern.test(trimmed));
}

// A home network gives each device, and over time each request, its own IPv6
// address inside one /64, so the whole /64 counts as that network.
const IPV6_PREFIX = 64;

/**
 * @param {string|null|undefined} allowed - The address that the owner allowed.
 * @param {string} address - The caller's address, of the same family.
 * @returns {boolean}
 */
function isSameNetwork(allowed, address) {
  if (!allowed) return false;
  if (net.isIPv4(address)) return allowed === address;
  const list = new net.BlockList();
  list.addSubnet(allowed, IPV6_PREFIX, "ipv6");
  return list.check(address, "ipv6");
}

module.exports = { matchesAgentKey, isAgentAllowed, isSameNetwork, ALLOWED_WRITES };
