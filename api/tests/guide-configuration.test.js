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

// ── Pictures guide rows (plan §2.10) ─────────────────────────────────────────
{
  const fsPic = require("fs");
  const pathPic = require("path");
  const rootPic = pathPic.resolve(__dirname, "..", "..");
  const GUIDE_PIC = "setup/ARCHITECTURE/configuration.md";
  const FILES_PIC = {"model": "api/models/picture.model.js", "config": "api/config/content-pages.js", "guide": "setup/ARCHITECTURE/configuration.md"};
  const readPic = (rel) => fsPic.readFileSync(pathPic.join(rootPic, rel), "utf8");
  const textsPic = () => Object.fromEntries(
    Object.entries(FILES_PIC).map(([key, rel]) => [key, readPic(rel)]));
  const holdsPic = (t) => (t.model.includes('require("../config")') && t.config.includes("CONTENT_PAGES") &&
    t.guide.includes("Pictures reads the one `db` connection") &&
    t.guide.includes("`CONTENT_PAGES` stays owned here"));
  describe(`${GUIDE_PIC} row 4: Pictures as a db user, CONTENT_PAGES ownership unchanged`, () => {
    test("the scan finds the named files and the rule holds", () => {
      const t = textsPic();
      for (const [key, rel] of Object.entries(FILES_PIC)) {
        assert.ok(t[key].length > 0, `${rel}:1 is empty. Rule: ${GUIDE_PIC}, row 4: Pictures as a db user, CONTENT_PAGES ownership unchanged.`);
      }
      assert.ok(holdsPic(t),
        `${Object.values(FILES_PIC)[0]}:1 breaks the rule. Rule: ${GUIDE_PIC}, row 4: Pictures as a db user, CONTENT_PAGES ownership unchanged.`);
    });
    test("a broken copy is rejected", () => {
      const t = textsPic();
      for (const [key, from, to] of [["guide", "Pictures reads the one `db` connection", "Pictures opens its own connection"]]) {
        assert.ok(t[key].includes(from),
          `${FILES_PIC[key]}:1 lacks "${from}", so the fail-proof cannot run. Rule: ${GUIDE_PIC}, row 4: Pictures as a db user, CONTENT_PAGES ownership unchanged.`);
        assert.ok(!holdsPic({ ...t, [key]: t[key].replaceAll(from, to) }),
          `The check accepted a broken ${FILES_PIC[key]}. Rule: ${GUIDE_PIC}, row 4: Pictures as a db user, CONTENT_PAGES ownership unchanged.`);
      }
    });
  });
}
