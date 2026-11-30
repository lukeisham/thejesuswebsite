// Guide test for setup/ARCHITECTURE/credentials.md ("Cross-module behaviour", row 1).
//
// This file does not test behaviour. It reads source files as text and fails
// when code breaks a rule that the guide states. The check is a pure function
// of the file texts, so the "each scan can fail" block can feed it a broken copy.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

const REPO = path.resolve(__dirname, "..", "..");
const GUIDE = "setup/ARCHITECTURE/credentials.md";
const MODEL = "api/models/credential.model.js";
const CLEANUP = "api/scripts/cleanup-credentials.js";

function read(relPath) {
  return fs.readFileSync(path.join(REPO, relPath), "utf8");
}

/** The LIMIT that the login read puts on its query, or null when none is found. */
function loginLimit(modelText) {
  const match = modelText.match(/getByUserHandleForLogin[\s\S]*?LIMIT (\d+)/);
  return match ? Number(match[1]) : null;
}

/** The KEEP count that the cleanup script retains, or null when none is found. */
function cleanupKeep(cleanupText) {
  const match = cleanupText.match(/const KEEP = (\d+);/);
  return match ? Number(match[1]) : null;
}

/** Row 1: the login read and the cleanup keep the same number of credentials. */
function rowOneHolds(modelText, cleanupText) {
  const limit = loginLimit(modelText);
  const keep = cleanupKeep(cleanupText);
  return limit !== null && keep !== null && limit === keep;
}

describe(`${GUIDE} cross-module behaviour: login limit matches cleanup keep`, () => {
  test(`row 1: ${MODEL} and ${CLEANUP} use the same count of 64`, () => {
    const modelText = read(MODEL);
    const cleanupText = read(CLEANUP);
    assert.ok(loginLimit(modelText) !== null, `${MODEL} has no LIMIT after getByUserHandleForLogin. Rule: ${GUIDE}, row 1.`);
    assert.ok(cleanupKeep(cleanupText) !== null, `${CLEANUP} has no "const KEEP = n;". Rule: ${GUIDE}, row 1.`);
    assert.ok(
      rowOneHolds(modelText, cleanupText),
      `${MODEL} reads ${loginLimit(modelText)} credentials for login, but ${CLEANUP} keeps ${cleanupKeep(cleanupText)}. Rule: ${GUIDE}, row 1.`,
    );
  });
});

describe(`${GUIDE} each scan can fail`, () => {
  test("row 1: a login LIMIT that differs from KEEP is rejected", () => {
    const modelText = read(MODEL);
    const cleanupText = read(CLEANUP);
    const altered = modelText.replace(/(getByUserHandleForLogin[\s\S]*?LIMIT )64/, "$132");
    assert.ok(rowOneHolds(modelText, cleanupText));
    assert.ok(!rowOneHolds(altered, cleanupText), "The check accepted a login LIMIT of 32 against KEEP 64.");
  });
});
