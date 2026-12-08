// Comment check (TEST-11, mark `bug`, rule CORE-2): no dates, issue numbers,
// plan numbers or names in a comment. It cannot see the other breaks of CORE-2,
// such as a comment that restates its line. Migrations are not read (MIG-2).

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const { read, source, lineOf, assertOnlyListed } = require("./helpers/rule-scan");

const KNOWN_HISTORY = {
  "Wikipedia algorithm/audit/audit-labeller.html": [1, "issue 510"],
  "Wikipedia algorithm/audit/audit-labeller.template.html": [1, "issue 510"],
  "Wikipedia algorithm/families/config.py": [2, "issue 510"],
  "Wikipedia algorithm/families/stores.py": [1, "issue 510"],
  "scripts/sync-vector-stores.sh": [1, "issue 510"],
  "Wikipedia algorithm/calibrate.py": [1, "issue 510"],
  "Wikipedia algorithm/classifier/config.py": [6, "issue 510"],
  "Wikipedia algorithm/classifier/export.py": [1, "issue 510"],
  "Wikipedia algorithm/families/export.py": [1, "issue 510"],
  "Wikipedia algorithm/scripts/rank_diff.py": [2, "issue 510"],
  "Wikipedia algorithm/vector-sidecar/app.py": [2, "issue 510"],
  "Wikipedia algorithm/vector-sidecar/embedder.py": [1, "issue 510"],
  "Wikipedia algorithm/vector-sidecar/store.py": [1, "issue 510"],
  "api/lib/vector-sidecar-client.js": [2, "issue 510"],
  "api/scripts/generate-maps/svg-builder.js": [1, "issue 510"],
  "ecosystem.config.js": [1, "issue 510"],
  "frontend/assets/js/arbor/arbor-render.js": [1, "issue 510"],
  "frontend/assets/js/historiography-detail.js": [2, "issue 510"],
  "scripts/pm2-apply.js": [1, "issue 510"],
  "scripts/sync-vector-sidecar.sh": [1, "issue 510"],
};

// A quoted date is an example value, and "Luke 1:1" is a Bible reference.
const BANNED = /(?<!["'`])\b20\d\d-\d\d-\d\d\b|\bissue\s*#\s*\d+|\bplan\s+\d+\b|\bLuke\b(?!\s*\d)/i;

const SLASH_BLOCK = /(?<=^|\s)\/\*[\s\S]*?\*\//g;
const SLASH_LINE = /(?<=^|\s)\/\/[^\n]*/g;
const HTML_BLOCK = /<!--[\s\S]*?-->/g;
const HASH_LINE = /(?<=^[ \t]*)#[^\n]*/gm;
const DASH_LINE = /(?<=^[ \t]*)--[^\n]*/gm;

const COMMENT_FORMS = {
  js: [SLASH_BLOCK, SLASH_LINE],
  mjs: [SLASH_BLOCK, SLASH_LINE],
  css: [SLASH_BLOCK],
  html: [HTML_BLOCK, SLASH_BLOCK, SLASH_LINE],
  py: [HASH_LINE],
  sh: [HASH_LINE],
  yml: [HASH_LINE],
  conf: [HASH_LINE],
  sql: [DASH_LINE],
};

/** One hit for each line of a comment that holds banned text. */
function historyInComments(file, text) {
  const hits = new Map();
  for (const form of COMMENT_FORMS[file.split(".").pop()]) {
    for (const comment of text.matchAll(form)) {
      comment[0].split("\n").forEach((part, offset) => {
        if (!BANNED.test(part)) return;
        const line = lineOf(text, comment.index) + offset;
        hits.set(line, { file, line, text: part.trim().slice(0, 100) });
      });
    }
  }
  return [...hits.values()];
}

describe("rules: comments", () => {
  test("CORE-2: no history or names in a comment", () => {
    const files = source(...Object.keys(COMMENT_FORMS).map((ext) => `.${ext}`)).filter(
      (file) => !file.startsWith("database/migrations/"),
    );
    assert.ok(files.length > 300, "The scan found too few files.");
    assertOnlyListed("CORE-2", files.flatMap((file) => historyInComments(file, read(file))), KNOWN_HISTORY);
  });
});

describe("rules: comment check can fail", () => {
  test("each kind of banned text is reported, and the same text in code is not", () => {
    assert.equal(historyInComments("a.js", "// changed 2026-01-02").length, 1);
    assert.equal(historyInComments("a.py", "# see issue #12").length, 1);
    assert.equal(historyInComments("a.css", "/*\n per Plan 4\n*/")[0].line, 2);
    assert.equal(historyInComments("a.js", 'const since = "2026-01-02";').length, 0);
  });
});
