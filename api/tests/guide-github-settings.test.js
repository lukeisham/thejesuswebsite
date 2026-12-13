// Guide test for setup/ARCHITECTURE/github-settings.md.
//
// This file does not test behaviour. It reads the workflow files as text and
// fails when one breaks a rule that the guide states. Each failure message
// names the rule, the file and line, and the guide. GitHub's own settings are
// not in the repository: api/scripts/check-github-settings.js reads them, and
// this file only checks that the script covers each setting the guide lists.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

const { SETTINGS } = require("../scripts/check-github-settings");

const REPO = path.resolve(__dirname, "..", "..");
const GUIDE = "setup/ARCHITECTURE/github-settings.md";
const WORKFLOWS = ".github/workflows";

// Row 1: the Actions setting allows GitHub's own actions and this account's.
// "./" is an action kept in this repository.
const ALLOWED_PREFIXES = ["actions/", "github/", "lukeisham/", "./"];

function workflowFiles() {
  return fs
    .readdirSync(path.join(REPO, WORKFLOWS))
    .filter((name) => name.endsWith(".yml") || name.endsWith(".yaml"))
    .map((name) => `${WORKFLOWS}/${name}`);
}

function read(relPath) {
  return fs.readFileSync(path.join(REPO, relPath), "utf8");
}

// Every `uses:` value in a workflow, with its line number. A commented-out
// line is skipped.
function usesLines(text) {
  const found = [];
  text.split("\n").forEach((line, i) => {
    const match = line.match(/^\s*(?:-\s+)?uses:\s*["']?([^"'\s#]+)/);
    if (match) found.push({ value: match[1], line: i + 1 });
  });
  return found;
}

// The `uses:` values that come from an owner the Actions setting refuses.
function disallowedUses(text) {
  return usesLines(text).filter(({ value }) => !ALLOWED_PREFIXES.some((p) => value.startsWith(p)));
}

// Row 2: a top-level `permissions:` key, at the start of a line.
function hasTopLevelPermissions(text) {
  return /^permissions:/m.test(text);
}

// The checks must be able to fail, or a passing run proves nothing.
describe(`${GUIDE}: the checks can fail`, () => {
  test("a third-party action is reported", () => {
    const sample = "steps:\n  - uses: someone/tool@v1\n  - uses: actions/checkout@v4\n";
    assert.deepEqual(disallowedUses(sample), [{ value: "someone/tool@v1", line: 2 }]);
  });

  test("a workflow with only a job-level permissions block is reported", () => {
    assert.equal(hasTopLevelPermissions("jobs:\n  build:\n    permissions:\n      contents: read\n"), false);
    assert.equal(hasTopLevelPermissions("permissions:\n  contents: read\n"), true);
  });
});

describe(`${GUIDE} row 1: workflows use only allowed actions`, () => {
  test("the scan finds at least one uses: line", () => {
    const total = workflowFiles().reduce((n, f) => n + usesLines(read(f)).length, 0);
    assert.ok(total > 0, `No uses: line found in ${WORKFLOWS}. The scan is broken. Rule: ${GUIDE}, section 1, row 1.`);
  });

  for (const file of workflowFiles()) {
    test(file, () => {
      for (const { value, line } of disallowedUses(read(file))) {
        assert.fail(
          `${file}:${line} uses ${value}, which the Actions setting refuses. ` +
            `Use an action from ${ALLOWED_PREFIXES.join(", ")}. Rule: ${GUIDE}, section 1, row 1.`
        );
      }
    });
  }
});

describe(`${GUIDE} row 2: every workflow declares its token permissions`, () => {
  for (const file of workflowFiles()) {
    test(file, () => {
      assert.ok(
        hasTopLevelPermissions(read(file)),
        `${file}:1 has no top-level permissions: block. Add one that names only what the workflow needs. Rule: ${GUIDE}, section 1, row 2.`
      );
    });
  }
});

describe(`${GUIDE} section 2: the settings check covers each row`, () => {
  test("api/scripts/check-github-settings.js and the table name the same settings", () => {
    const section = read(GUIDE).split("## 2. Shape")[1].split("## 3.")[0];
    const rows = section
      .split("\n")
      .filter((line) => line.startsWith("|") && !/^\| (Setting|:--)/.test(line))
      .map((line) => line.split("|")[1].trim());
    assert.ok(rows.length > 0, `No settings row found. The scan is broken. Rule: ${GUIDE}, section 2.`);
    assert.deepEqual(
      [...SETTINGS].sort(),
      rows.sort(),
      `api/scripts/check-github-settings.js and ${GUIDE}, section 2, must list the same settings.`
    );
  });
});
