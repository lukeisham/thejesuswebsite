// The networks that the agent key works from. middleware/auth.js reads them and
// records each refused address; routes/agent-network.js lets the owner allow one.
const db = require("../config");

const getNetworks = () =>
  db.prepare("SELECT family, allowed, tried, tried_at FROM agent_network ORDER BY family LIMIT 2").all();

/**
 * @param {4|6} family
 * @param {string} address - A refused address.
 * @returns {void}
 */
function recordTried(family, address) {
  db.prepare(
    `INSERT INTO agent_network (family, tried, tried_at) VALUES (?, ?, ?)
     ON CONFLICT (family) DO UPDATE SET tried = excluded.tried, tried_at = excluded.tried_at`,
  ).run(family, address, new Date().toISOString());
}

/**
 * The address must still be the last one refused, so that the owner never
 * allows one that replaced it after the page was shown.
 *
 * @param {string} address
 * @returns {boolean} False when no refused address matches.
 */
function allowTried(address) {
  return db.prepare("UPDATE agent_network SET allowed = tried WHERE tried = ?").run(address).changes > 0;
}

/** @returns {void} */
function clearAllowed() {
  db.prepare("UPDATE agent_network SET allowed = NULL").run();
}

module.exports = { getNetworks, recordTried, allowTried, clearAllowed };
