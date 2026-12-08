// Pointer check (TEST-11, mark `pointer`): each repo path that a guide names
// exists. setup/scripts/check-architecture-docs.js does the scan. This file
// reads its report, so a change to that report format breaks this test.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");
const { spawnSync } = require("child_process");
const { REPO } = require("./helpers/rule-scan");

const CHECKER = "setup/scripts/check-architecture-docs.js";
// Output folders that git ignores, so a clean clone does not hold them.
const MADE_AT_RUN_TIME = ["api/perf-results"];

/** @returns {string[]} The dead paths in the checker's report. */
const deadPaths = (report) =>
  [...report.replace(/\x1b\[\d+m/g, "").matchAll(/✗\s+:\d+\s+(.+)$/gm)].map((m) => m[1].trim());

describe("rules: pointer", () => {
  test("each path in the architecture guides exists", () => {
    const run = spawnSync(process.execPath, [path.join(REPO, CHECKER)], { encoding: "utf8" });
    assert.match(run.stdout, /\d{2,} path reference\(s\) checked/, `${CHECKER} checked no paths: ${run.stderr}`);
    const dead = deadPaths(run.stdout);
    assert.equal(run.status !== 0, dead.length > 0, `${CHECKER} failed, but this test read no dead path.`);
    assert.deepEqual(dead.filter((p) => !MADE_AT_RUN_TIME.includes(p)), [], `Run: node ${CHECKER}`);
  });
});

describe("rules: pointer check can fail", () => {
  test("a dead path is read from the report", () => {
    assert.deepEqual(deadPaths("  \x1b[31m✗\x1b[0m \x1b[2m:64\x1b[0m api/gone.js\n"), ["api/gone.js"]);
  });
});
