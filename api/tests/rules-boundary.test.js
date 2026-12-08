// Boundary check (TEST-11, mark `boundary`): imports resolve, and outside calls
// have a timeout. The sign-in gate of write routes (guide-api-routes.test.js) and
// the one fetch() file of each side (guide-public-data-access.test.js,
// guide-admin-api-client.test.js) are checked there, not here.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const { REPO, read, source, stripComments, lineOf, compareList, assertOnlyListed } = require("./helpers/rule-scan");

const KNOWN_NO_TIMEOUT = {
  "mcp-server/server.js": [1, "issue 507"],
};

const IMPORT = /(?:^\s*(?:import|export)\b[^"'`;]*?\bfrom\s*|^\s*import\s*|\brequire\(\s*|\bimport\(\s*)["'](\.{1,2}\/[^"'?#]+)/gm;

function importTargets(file, text) {
  return [...stripComments(text).matchAll(IMPORT)].map((m) => ({ file, spec: m[1] }));
}

function resolvesFrom(file, spec) {
  const base = path.join(REPO, path.dirname(file), spec);
  return [base, `${base}.js`, `${base}.json`, path.join(base, "index.js")].some(
    (candidate) => fs.existsSync(candidate) && fs.statSync(candidate).isFile(),
  );
}

/** The text of a call from its opening bracket to the matching one. */
function callText(text, open) {
  let depth = 0;
  for (let i = open; i < text.length; i += 1) {
    if (text[i] === "(") depth += 1;
    if (text[i] === ")" && (depth -= 1) === 0) return text.slice(open, i + 1);
  }
  return text.slice(open);
}

const fetchCalls = (text) => [...text.matchAll(/(?<![\w.]|function )fetch\(/g)];

function fetchesWithNoSignal(file, text) {
  const code = stripComments(text);
  return fetchCalls(code)
    .filter((m) => !/\bsignal\b/.test(callText(code, m.index + m[0].length - 1)))
    .map((m) => {
      const line = lineOf(code, m.index);
      return { file, line, text: text.split("\n")[line - 1].trim() };
    });
}

// The error registry only names fetch() in its message text.
const apiSources = () =>
  source(".js", ".mjs").filter(
    (f) => (f.startsWith("api/") || f.startsWith("mcp-server/")) && f !== "api/lib/error-codes.js",
  );

describe("rules: boundary", () => {
  test("each relative import resolves", () => {
    const targets = source(".js", ".mjs").flatMap((file) => importTargets(file, read(file)));
    assert.ok(targets.length > 100, "The scan found too few imports.");
    assert.deepEqual(targets.filter((t) => !resolvesFrom(t.file, t.spec)).map((t) => `${t.file}: ${t.spec}`), []);
  });

  test("API-9: each server fetch() has a timeout signal", () => {
    const files = apiSources();
    assert.ok(files.some((file) => fetchCalls(read(file)).length > 0), "The scan found no fetch() call.");
    assertOnlyListed("API-9", files.flatMap((file) => fetchesWithNoSignal(file, read(file))), KNOWN_NO_TIMEOUT);
  });
});

describe("rules: boundary checks can fail", () => {
  test("a missing import is not resolved", () => {
    const [target] = importTargets("api/server.js", 'const x = require("./no-such-file");');
    assert.equal(resolvesFrom(target.file, target.spec), false);
  });

  test("a fetch() with no signal is reported, and one with a signal is not", () => {
    assert.equal(fetchesWithNoSignal("a.js", "await fetch(url);").length, 1);
    assert.equal(fetchesWithNoSignal("a.js", "await fetch(url, { signal: AbortSignal.timeout(5) });").length, 0);
  });

  test("a listed break that is gone is reported", () => {
    assert.equal(compareList([], { "a.js": [1, "reason"] }).gone.length, 1);
  });
});
