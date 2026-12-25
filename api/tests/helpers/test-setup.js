// Session reset for the route tests.
//
// middleware/auth.js holds sessions in the test file's in-memory database, so a
// session cannot reach another file. It can reach a later test in the same file, so call clearAuthSessions() in a
// beforeEach hook where a test must start with no session (TEST-4).

const requireAuth = require("../../middleware/auth");

function clearAuthSessions() {
  requireAuth.clearSessions();
}

module.exports = { clearAuthSessions };
