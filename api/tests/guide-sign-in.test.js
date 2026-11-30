// Guide test for setup/ARCHITECTURE/sign-in.md ("Cross-module behaviour", rows 1 to 3).
//
// This file does not test behaviour. It reads source files as text and fails
// when code breaks a rule that the guide states. Each check is a pure function
// of the file texts, so the "each scan can fail" block can feed it a broken copy.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

const REPO = path.resolve(__dirname, "..", "..");
const GUIDE = "setup/ARCHITECTURE/sign-in.md";
const LOGIN_PAGE = "admin/auth/login.html";
const REDIRECTORS = ["admin.js", "admin-http.js", "auth.js", "admin-layout.js"].map((f) => `admin/assets/js/${f}`);
const SESSION_CHECK = "admin/assets/js/auth.js";
const SESSION_ROUTES = "api/routes/auth.js";
const ADD_CALLER = "admin/assets/js/admin-credentials.js";
const ADD_ROUTES = "api/routes/passkey.js";
const ADD_FIELDS = ["attemptId", "id", "clientDataJSON", "publicKeyPem"];

function read(relPath) {
  return fs.readFileSync(path.join(REPO, relPath), "utf8");
}

/** Row 1: each script that sends the admin to sign in names the page. */
function rowOneHolds(scriptTexts) {
  return scriptTexts.every((text) => /["']([./]*|\/admin\/)auth\/login\.html["']/.test(text));
}

function rowTwoHolds(checkText, routeText) {
  return (
    checkText.includes('"/api/auth/me"') &&
    checkText.includes('"/api/auth/logout"') &&
    /router\.get\("\/me"[\s\S]*?status\(401\)/.test(routeText) &&
    /router\.post\("\/logout"[\s\S]*?destroySession/.test(routeText)
  );
}

/** Row 3: the caller's payload and the add/verify handler name the same fields. */
function rowThreeHolds(callerText, routeText) {
  const payload = callerText.match(/await verifyAddCredential\(\{([\s\S]*?)\}\);/)?.[1] ?? "";
  const taken = routeText.match(/"\/credentials\/add\/verify"[\s\S]*?const \{([^}]*)\} = req\.body;/)?.[1] ?? "";
  const names = taken.split(",").map((n) => n.trim()).filter(Boolean);
  return (
    ADD_FIELDS.every((field) => new RegExp(`^\\s*${field}:`, "m").test(payload)) &&
    [...names].sort().join() === [...ADD_FIELDS].sort().join()
  );
}

describe(`${GUIDE} cross-module behaviour`, () => {
  test(`row 1: ${LOGIN_PAGE} exists and the admin scripts point at it`, () => {
    assert.ok(fs.existsSync(path.join(REPO, LOGIN_PAGE)), `${LOGIN_PAGE} is missing. Rule: ${GUIDE}, row 1.`);
    const missing = REDIRECTORS.filter((file) => !rowOneHolds([read(file)]));
    assert.deepEqual(missing, [], `A script no longer names auth/login.html. Rule: ${GUIDE}, row 1.`);
  });

  test(`row 2: ${SESSION_CHECK} and ${SESSION_ROUTES} agree on the session routes`, () => {
    assert.ok(rowTwoHolds(read(SESSION_CHECK), read(SESSION_ROUTES)), `The session routes differ between ${SESSION_CHECK} and ${SESSION_ROUTES}. Rule: ${GUIDE}, row 2.`);
  });

  test(`row 3: ${ADD_CALLER} sends the fields that ${ADD_ROUTES} reads`, () => {
    assert.ok(rowThreeHolds(read(ADD_CALLER), read(ADD_ROUTES)), `The add-passkey fields differ between ${ADD_CALLER} and ${ADD_ROUTES}. Rule: ${GUIDE}, row 3.`);
  });
});

describe(`${GUIDE} each scan can fail`, () => {
  test("row 1: a script that points elsewhere is rejected", () => {
    assert.ok(!rowOneHolds(['window.location.href = "/admin/auth/signin.html";']));
  });

  test("row 2: a session route that stops answering 401 is rejected", () => {
    const altered = read(SESSION_ROUTES).replace("status(401)", "status(200)");
    assert.ok(!rowTwoHolds(read(SESSION_CHECK), altered));
  });

  test("row 3: a renamed payload field is rejected", () => {
    const altered = read(ADD_CALLER).replace("publicKeyPem: Passkey", "publicKey: Passkey");
    assert.ok(!rowThreeHolds(altered, read(ADD_ROUTES)));
  });
});
