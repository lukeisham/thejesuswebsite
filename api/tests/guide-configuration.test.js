// Guide test for setup/ARCHITECTURE/configuration.md ("Cross-module behaviour", rows 1 to 3).
//
// This file does not test behaviour. It reads source files as text and fails
// when code breaks a rule that the guide states. Each check is a pure function
// of the file text, so the "each scan can fail" block can feed it a broken copy.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

const REPO = path.resolve(__dirname, "..", "..");
const GUIDE = "setup/ARCHITECTURE/configuration.md";

function read(relPath) {
  return fs.readFileSync(path.join(REPO, relPath), "utf8");
}

/** The module named by the first `require` in the code, ignoring comment lines. */
function firstRequire(text) {
  const code = text.split("\n").filter((line) => !line.trim().startsWith("//")).join("\n");
  const m = /require\(\s*["']([^"']+)["']\s*\)/.exec(code);
  return m ? m[1] : null;
}

const CHECKS = {
  // Row 1: load-env runs before any module that reads process.env at load time.
  "row 1: api/server.js loads the environment first": (text) => firstRequire(text) === "./config/load-env",
  // Row 2: a production start refuses to run without RP_ID.
  "row 2: validateProdEnv requires RP_ID in production": (text) =>
    /if \(process\.env\.NODE_ENV === "production"\) \{\s*if \(!process\.env\.RP_ID\) \{/.test(text),
  // Row 3: the one connection turns foreign keys on.
  "row 3: api/config.js turns foreign keys on": (text) =>
    /db\.pragma\(\s*["']foreign_keys = ON["']\s*\)/.test(text),
};

const FILES = {
  "row 1: api/server.js loads the environment first": "api/server.js",
  "row 2: validateProdEnv requires RP_ID in production": "api/config/load-env.js",
  "row 3: api/config.js turns foreign keys on": "api/config.js",
};

// A broken copy of each file, that the matching check must reject.
const BROKEN = {
  "row 1: api/server.js loads the environment first": (text) =>
    text.replace('require("./config/load-env")();', 'require("express");\nrequire("./config/load-env")();'),
  "row 2: validateProdEnv requires RP_ID in production": (text) =>
    text.replace('if (!process.env.RP_ID) {', 'if (false) {'),
  "row 3: api/config.js turns foreign keys on": (text) =>
    text.replace("db.pragma('foreign_keys = ON');", "db.pragma('foreign_keys = OFF');"),
};

describe(`${GUIDE} cross-module behaviour: each row holds in the code`, () => {
  for (const [name, check] of Object.entries(CHECKS)) {
    test(`${name} (${FILES[name]})`, () => {
      assert.ok(
        check(read(FILES[name])),
        `${GUIDE} ${name}. The code in ${FILES[name]} no longer holds this rule.`,
      );
    });
  }
});

describe(`${GUIDE} each scan can fail`, () => {
  for (const [name, check] of Object.entries(CHECKS)) {
    test(`${name}: a broken copy is rejected`, () => {
      const real = read(FILES[name]);
      const broken = BROKEN[name](real);
      assert.notEqual(broken, real, `The broken copy for ${name} must differ from the real file.`);
      assert.ok(!check(broken), `${name}: the check accepted a broken copy.`);
    });
  }
});
