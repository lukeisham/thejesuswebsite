// Guide test for setup/ARCHITECTURE/wikipedia-ranking-pipeline.md.
//
// This file does not test behaviour. It reads source files as text and fails
// when code breaks a rule that the guide states. Each failure message names
// the rule, the file and line, and the guide.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

const REPO = path.resolve(__dirname, "..", "..");
const GUIDE = "setup/ARCHITECTURE/wikipedia-ranking-pipeline.md";
const ALGO = "Wikipedia algorithm";
const LIVE_HEAD_FILE = "paragraph-head.json";
const WRITER = `${ALGO}/scripts/train_paragraph_head.py`;
const EXPERIMENT_TRAINER = `${ALGO}/scripts/train_agreement_head.py`;
const EXPERIMENT_PREFIX = "paragraph-head-twoclass-";

// Files that may name PARAGRAPH_HEAD_PATH, and why. Every other Python file in
// the algorithm folder that names it fails the test.
const MAY_NAME_HEAD_PATH = {
  [`${ALGO}/classifier/config.py`]: "defines the path",
  [`${ALGO}/classifier/paragraph_head.py`]: "loads the head for scoring_rule=\"head\"",
  [`${ALGO}/scripts/build_audit_sample.py`]: "reads the head to sample paragraphs; never writes it",
  [WRITER]: "the one script that writes the live head",
};

// Files that may hold the quoted file name "paragraph-head.json". Prose in a
// docstring is not quoted, so it never matches.
const MAY_QUOTE_HEAD_FILE = {
  [`${ALGO}/classifier/config.py`]: "defines the path",
};

function read(relPath) {
  return fs.readFileSync(path.join(REPO, relPath), "utf8");
}

function lineOf(text, index) {
  return text.slice(0, index).split("\n").length;
}

// Python files under the algorithm folder that the head code can live in.
// The virtual environments and the sidecar are not part of the training code.
function pythonFiles() {
  const found = [];
  const skip = new Set([".venv", ".venv-classifier", "__pycache__", "vector-sidecar", "node_modules"]);
  function walk(dir) {
    for (const entry of fs.readdirSync(path.join(REPO, dir), { withFileTypes: true })) {
      if (skip.has(entry.name)) continue;
      const rel = `${dir}/${entry.name}`;
      if (entry.isDirectory()) walk(rel);
      else if (entry.name.endsWith(".py")) found.push(rel);
    }
  }
  walk(ALGO);
  return found;
}

describe(`${GUIDE}: exceptions name files that exist`, () => {
  test("every file in an exception list is still in the repo", () => {
    for (const file of [...Object.keys(MAY_NAME_HEAD_PATH), ...Object.keys(MAY_QUOTE_HEAD_FILE)]) {
      assert.ok(
        fs.existsSync(path.join(REPO, file)),
        `${file} is in an exception list of this test but does not exist. Remove or rename the entry. Rule: ${GUIDE}, Cross-module behaviour row 6.`
      );
    }
  });
});

describe(`${GUIDE}: only ${WRITER} writes ${LIVE_HEAD_FILE}`, () => {
  test("no other Python file names PARAGRAPH_HEAD_PATH", () => {
    for (const file of pythonFiles()) {
      if (file in MAY_NAME_HEAD_PATH) continue;
      const text = read(file);
      const at = text.indexOf("PARAGRAPH_HEAD_PATH");
      assert.equal(
        at,
        -1,
        `${file}:${lineOf(text, at)} names PARAGRAPH_HEAD_PATH. Only ${WRITER} writes the head that scoring_rule="head" loads. Write experiment output to another file. Rule: ${GUIDE}, Cross-module behaviour row 6.`
      );
    }
  });

  test(`no other Python file quotes the file name "${LIVE_HEAD_FILE}"`, () => {
    const quoted = new RegExp(`["']${LIVE_HEAD_FILE.replace(".", "\\.")}["']`);
    for (const file of pythonFiles()) {
      if (file in MAY_QUOTE_HEAD_FILE) continue;
      const text = read(file);
      const hit = text.match(quoted);
      assert.equal(
        hit,
        null,
        `${file}:${hit ? lineOf(text, hit.index) : 0} quotes "${LIVE_HEAD_FILE}". A second path to the live head lets a script overwrite it with no logged decision. Rule: ${GUIDE}, Cross-module behaviour row 6.`
      );
    }
  });

  test(`${EXPERIMENT_TRAINER} writes only files that start with ${EXPERIMENT_PREFIX}`, () => {
    const text = read(EXPERIMENT_TRAINER);
    assert.ok(
      text.includes(EXPERIMENT_PREFIX),
      `${EXPERIMENT_TRAINER} no longer builds output names that start with "${EXPERIMENT_PREFIX}". Rule: ${GUIDE}, Cross-module behaviour row 6.`
    );
  });
});

// ── Values that two modules must share ────────────────────────────────────────

const SIDECAR_PORT_FILES = ["ecosystem.config.js", "scripts/pm2-apply.js", "api/lib/vector-sidecar-client.js"];

// The quoted names between a declaration and the brace that closes it.
function quotedNames(file, declaration) {
  const block = read(file).match(new RegExp(`${declaration}[^\\n]*\\n([\\s\\S]*?)\\n[\\]})]`));
  assert.ok(block, `${file}: "${declaration}" was not found, so this test cannot read it. Guide: ${GUIDE}.`);
  return [...block[1].matchAll(/^\s*["']([a-z-]+)["']/gm)].map((match) => match[1]).sort();
}

describe(`${GUIDE}: values that two files share`, () => {
  test("the signal-check route and the sidecar accept the same family names", () => {
    const route = quotedNames("api/routes/wikipedia.js", "SIGNAL_FAMILY_WHITELIST = new Set");
    const sidecar = quotedNames(`${ALGO}/vector-sidecar/family_registry.py`, "FAMILY_STORE_MAP:");
    assert.ok(route.length > 0, `api/routes/wikipedia.js: no family names found. Guide: ${GUIDE}.`);
    assert.deepEqual(route, sidecar, `The family names differ, so one side refuses a family the other offers. Rule: ${GUIDE}, Cross-module behaviour row 18.`);
  });

  test("every file that reaches the sidecar uses one port", () => {
    const ports = SIDECAR_PORT_FILES.map((file) => {
      const hit = read(file).match(/(?:--port |127\.0\.0\.1:)(89\d\d)/);
      assert.ok(hit, `${file}: no sidecar port found. Rule: ${GUIDE}, Cross-module behaviour row 19.`);
      return hit[1];
    });
    assert.equal(new Set(ports).size, 1, `${SIDECAR_PORT_FILES.join(", ")} name ports ${ports.join(", ")}. Rule: ${GUIDE}, Cross-module behaviour row 19.`);
  });

  test("the sidecar binds to the loopback address only", () => {
    assert.match(read("ecosystem.config.js"), /uvicorn app:app --host 127\.0\.0\.1 /, `ecosystem.config.js does not bind the sidecar to 127.0.0.1. Rule: ${GUIDE}, Cross-module behaviour row 12.`);
  });

  test("the deploy script runs no Python", () => {
    assert.doesNotMatch(read("deploy.sh"), /\b(python3?|pip3?|venv)\b/i, `deploy.sh names Python, pip or a venv. Rule: ${GUIDE}, Cross-module behaviour row 1.`);
  });
});

// ── The label files ───────────────────────────────────────────────────────────

describe(`${GUIDE}: label files`, () => {
  test("a DeepSeek run does not write the live labels file by default", () => {
    const file = `${ALGO}/scripts/llm_label_corpus.py`;
    const output = read(file).match(/^DEFAULT_OUTPUT = .*"([^"]+)"$/m);
    assert.ok(output, `${file}: DEFAULT_OUTPUT was not found. Rule: ${GUIDE}, Cross-module behaviour row 20.`);
    assert.notEqual(output[1], "labels-corpus.json", `${file} writes over the live labels. Rule: ${GUIDE}, Cross-module behaviour row 20.`);
  });

  test("no label file is keyed by a title in its CSV form", () => {
    for (const file of [".calibrate-fetch-cache.json", "bucket-labels.json"]) {
      const encoded = Object.keys(JSON.parse(read(`${ALGO}/${file}`))).filter((title) => title.includes(" - "));
      assert.deepEqual(encoded, [], `${ALGO}/${file} has titles with " -" in place of a comma. Rule: ${GUIDE}, Cross-module behaviour row 21.`);
    }
  });

  test("the raw Jev labels hold no paragraph text", () => {
    const { records } = JSON.parse(read(`${ALGO}/jev-corpus.json`));
    const fields = new Set(records.flatMap(Object.keys));
    assert.deepEqual([...fields].sort(), ["article_title", "confidence", "label", "paragraph_index", "probabilities"],
      `${ALGO}/jev-corpus.json has a new field. A git-tracked label file must not hold paragraph text. Rule: ${GUIDE}, Cross-module behaviour row 13.`);
  });
});

// ── The import URL and the text-only rescore (rows 4, 22 and 23) ───────────────

const IMPORT_URL_COLUMN = "wikipedia_import_url";
const SCHEMA_FILE = "database/schema.sql";
const IMPORT_SCRIPT = "api/scripts/import-wikipedia-scoring.js";
const WIKI_MODEL = "api/models/wikipedia.model.js";
const RANK_ENGINE = "setup/SKILLS/!TheJesusWebsite-Wikipedia/scripts/rank_engine.py";

describe(`${GUIDE}: the import URL column (row 22)`, () => {
  test("wikipedia_articles has the import URL column in schema.sql", () => {
    const table = read(SCHEMA_FILE).match(/CREATE TABLE wikipedia_articles \([\s\S]*?\n\);/);
    assert.ok(table, `${SCHEMA_FILE}: CREATE TABLE wikipedia_articles was not found, so this test cannot read it. Rule: ${GUIDE}, Cross-module behaviour row 22.`);
    assert.ok(new RegExp(`\\b${IMPORT_URL_COLUMN}\\b`).test(table[0]), `${SCHEMA_FILE}: wikipedia_articles has no ${IMPORT_URL_COLUMN} column. Rule: ${GUIDE}, Cross-module behaviour row 22.`);
  });

  test("the import sets the import URL on insert", () => {
    const insert = read(IMPORT_SCRIPT).match(/INSERT INTO wikipedia_articles \([^)]*\)/);
    assert.ok(insert, `${IMPORT_SCRIPT}: the INSERT into wikipedia_articles was not found. Rule: ${GUIDE}, Cross-module behaviour row 22.`);
    assert.ok(insert[0].includes(IMPORT_URL_COLUMN), `${IMPORT_SCRIPT}: the insert does not set ${IMPORT_URL_COLUMN}. Rule: ${GUIDE}, Cross-module behaviour row 22.`);
  });

  test("the admin write whitelist does not name the import URL", () => {
    const writable = read(WIKI_MODEL).match(/const WRITABLE_COLUMNS = \[([\s\S]*?)\];/);
    assert.ok(writable, `${WIKI_MODEL}: WRITABLE_COLUMNS was not found, so this test cannot read it. Rule: ${GUIDE}, Cross-module behaviour row 22.`);
    assert.ok(writable[1].trim().length > 0, `${WIKI_MODEL}: WRITABLE_COLUMNS is empty, so the check cannot pass. Rule: ${GUIDE}, Cross-module behaviour row 22.`);
    assert.ok(!writable[1].includes(IMPORT_URL_COLUMN), `${WIKI_MODEL} lets the admin write ${IMPORT_URL_COLUMN}. Only the import sets it. Rule: ${GUIDE}, Cross-module behaviour row 22.`);
  });
});

describe(`${GUIDE}: the text-only rescore (row 23)`, () => {
  test("rank_engine.py defines the rescore-text subcommand beside rescore", () => {
    const text = read(RANK_ENGINE);
    assert.ok(/add_parser\("rescore-text"\)/.test(text), `${RANK_ENGINE}: the rescore-text subcommand is not defined. Rule: ${GUIDE}, Cross-module behaviour row 23.`);
    assert.ok(/add_parser\("rescore"\)/.test(text), `${RANK_ENGINE}: the full rescore subcommand is not defined. Rule: ${GUIDE}, Cross-module behaviour row 23.`);
  });

  test("rank_engine.py dispatches the rescore-text subcommand", () => {
    assert.ok(/args\.cmd == "rescore-text"/.test(read(RANK_ENGINE)), `${RANK_ENGINE}: args.cmd is never compared with "rescore-text", so the subcommand does nothing. Rule: ${GUIDE}, Cross-module behaviour row 23.`);
  });
});

// ── Shape: the cross-module table has the template columns (CORE-3) ───────────

describe(`${GUIDE} cross-module table: template columns and row numbers`, () => {
  const section = read(GUIDE).split("## 4. Cross-module behaviour")[1] ?? "";
  const tableLines = section.split("\n").filter((line) => /^\|/.test(line));
  const header = tableLines[0];
  const rows = tableLines.slice(2);

  test("the header is # | Must hold | Other side | Breaks silently if violated", () => {
    assert.ok(
      header && header.trim() === "| # | Must hold | Other side | Breaks silently if violated |",
      `${GUIDE}: the cross-module table header is "${header}". CORE-3 sets the columns to # | Must hold | Other side | Breaks silently if violated. Rule: ${GUIDE}, Cross-module behaviour.`
    );
  });

  test("the rows are numbered 1 to N in order", () => {
    const numbers = rows.map((row) => Number(row.split("|")[1].trim()));
    assert.deepEqual(numbers, rows.map((_, i) => i + 1), `${GUIDE}: the cross-module rows must be numbered 1 to ${rows.length} in order. Rule: ${GUIDE}, Cross-module behaviour.`);
  });
});
