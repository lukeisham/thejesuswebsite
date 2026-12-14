// Guide test for setup/ARCHITECTURE/sign-in.md ("Cross-module behaviour", rows 1 to 8).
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

const AUTH = "api/middleware/auth.js";
const CEREMONIES = "admin/assets/js/passkey.js";
const INVITE_PAGE = "admin/auth/invite.html";
const INVITE_SCRIPT = "admin/assets/js/invite-page.js";
const LINK_BUILDER = "admin/assets/js/admin-editors.js";
const MODEL = "api/models/credential.model.js";
const CLEANUP = "api/scripts/cleanup-credentials.js";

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

/** Row 4: first-run registration enrols the owner. */
function rowFourHolds(ceremonyText, authText) {
  const owner = authText.match(/const OWNER_HANDLE = "([^"]+)";/)?.[1];
  const sent = [...ceremonyText.matchAll(/handle: "([^"]+)"/g)].map((m) => m[1]);
  return sent.length > 0 && sent.every((handle) => handle === owner);
}

/** Row 5: the ceremony returns the three fields under the names the routes read. */
function rowFiveHolds(ceremonyText, routeText) {
  const returned = ceremonyText.match(/Passkey\.createCredential = [\s\S]*?return \{([\s\S]*?)\};/)?.[1] ?? "";
  const verifies = [...routeText.matchAll(/"\/(?:register|invite|credentials\/add)\/verify"[\s\S]*?const \{([^}]*)\} =\s*req\.body;/g)];
  return (
    verifies.length === 3 &&
    ["id", "clientDataJSON", "publicKeyPem"].every(
      (field) =>
        new RegExp(`^\\s*${field}:`, "m").test(returned) &&
        verifies.every((m) => new RegExp(`\\b${field}\\b`).test(m[1])),
    )
  );
}

/** Row 6: the link and the page agree, and the token stays after "#". */
function rowSixHolds(builderText, pageText) {
  return (
    builderText.includes('new URL("../auth/invite.html"') &&
    builderText.includes("url.hash = token;") &&
    pageText.includes("location.hash")
  );
}

describe(`${GUIDE} cross-module behaviour`, () => {
  test(`row 4: ${CEREMONIES} enrols the owner's handle`, () => {
    assert.ok(rowFourHolds(read(CEREMONIES), read(AUTH)), `A handle in ${CEREMONIES} differs from OWNER_HANDLE in ${AUTH}. Rule: ${GUIDE}, row 4.`);
  });

  test(`row 5: ${CEREMONIES} returns the fields that ${ADD_ROUTES} reads`, () => {
    assert.ok(rowFiveHolds(read(CEREMONIES), read(ADD_ROUTES)), `The new-passkey fields differ between ${CEREMONIES} and ${ADD_ROUTES}. Rule: ${GUIDE}, row 5.`);
  });

  test(`row 6: ${LINK_BUILDER} and ${INVITE_SCRIPT} agree on the invite link`, () => {
    assert.ok(fs.existsSync(path.join(REPO, INVITE_PAGE)), `${INVITE_PAGE} is missing. Rule: ${GUIDE}, row 6.`);
    assert.ok(rowSixHolds(read(LINK_BUILDER), read(INVITE_SCRIPT)), `The invite link differs between ${LINK_BUILDER} and ${INVITE_SCRIPT}. Rule: ${GUIDE}, row 6.`);
  });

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
  test("rows 4 to 6: a changed handle, field or link is rejected", () => {
    assert.ok(!rowFourHolds('{ handle: "owner" }', read(AUTH)));
    assert.ok(!rowFiveHolds(read(CEREMONIES).replace("publicKeyPem: Passkey", "publicKey: Passkey"), read(ADD_ROUTES)));
    assert.ok(!rowSixHolds(read(LINK_BUILDER).replace("url.hash = token;", "url.search = token;"), read(INVITE_SCRIPT)));
  });

  test("row 1: a script that points elsewhere is rejected", () => {
    assert.ok(!rowOneHolds(['window.location.href = "/admin/auth/signin.html";']));
  });

  test("row 2: a session route that stops answering 401 is rejected", () => {
    const altered = read(SESSION_ROUTES).replace("status(401)", "status(200)");
    assert.ok(!rowTwoHolds(read(SESSION_CHECK), altered));
  });

  test("row 3: a renamed payload field is rejected", () => {
    const altered = read(ADD_CALLER).replace("publicKeyPem: created", "publicKey: created");
    assert.ok(!rowThreeHolds(altered, read(ADD_ROUTES)));
  });
});

/** The LIMIT that the login read puts on its query, or null when none is found. */
function loginLimit(modelText) {
  const match = modelText.match(/getForLogin[\s\S]*?LIMIT (\d+)/);
  return match ? Number(match[1]) : null;
}

/** The KEEP count that the cleanup script retains, or null when none is found. */
function cleanupKeep(cleanupText) {
  const match = cleanupText.match(/const KEEP = (\d+);/);
  return match ? Number(match[1]) : null;
}

/** Row 7: the login read and the cleanup keep the same number of credentials. */
function rowSevenHolds(modelText, cleanupText) {
  const limit = loginLimit(modelText);
  const keep = cleanupKeep(cleanupText);
  return limit !== null && keep !== null && limit === keep;
}

/** Row 8: the script adds to the Admin global and never declares it. */
function rowEightHolds(scriptText) {
  return /^Admin\.Credentials = /m.test(scriptText) && !/^(?:const|let|var|class|function) Admin\b/m.test(scriptText);
}

describe(`${GUIDE} cross-module behaviour: one declaration of Admin`, () => {
  test(`row 8: ${ADD_CALLER} adds to Admin and does not declare it`, () => {
    assert.ok(rowEightHolds(read(ADD_CALLER)), `${ADD_CALLER} must set Admin.Credentials and declare no top-level Admin. Rule: ${GUIDE}, row 8.`);
  });
});

describe(`${GUIDE} cross-module behaviour: login limit matches cleanup keep`, () => {
  test(`row 7: ${MODEL} and ${CLEANUP} use the same count of 64`, () => {
    const modelText = read(MODEL);
    const cleanupText = read(CLEANUP);
    assert.ok(loginLimit(modelText) !== null, `${MODEL} has no LIMIT after getForLogin. Rule: ${GUIDE}, row 7.`);
    assert.ok(cleanupKeep(cleanupText) !== null, `${CLEANUP} has no "const KEEP = n;". Rule: ${GUIDE}, row 7.`);
    assert.ok(
      rowSevenHolds(modelText, cleanupText),
      `${MODEL} reads ${loginLimit(modelText)} credentials for login, but ${CLEANUP} keeps ${cleanupKeep(cleanupText)}. Rule: ${GUIDE}, row 7.`,
    );
  });
});

describe(`${GUIDE} each login limit and Admin scan can fail`, () => {
  test("row 8: a second declaration of Admin is rejected", () => {
    const altered = `const Admin = window.Admin;\n${read(ADD_CALLER)}`;
    assert.ok(!rowEightHolds(altered), "The check accepted a script that declares Admin.");
  });

  test("row 7: a login LIMIT that differs from KEEP is rejected", () => {
    const modelText = read(MODEL);
    const cleanupText = read(CLEANUP);
    const altered = modelText.replace(/(getForLogin[\s\S]*?LIMIT )64/, "$132");
    assert.ok(rowSevenHolds(modelText, cleanupText));
    assert.ok(!rowSevenHolds(altered, cleanupText), "The check accepted a login LIMIT of 32 against KEEP 64.");
  });
});
