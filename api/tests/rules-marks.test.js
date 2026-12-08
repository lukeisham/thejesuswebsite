// Mark check (TEST-11): the Rule Checks table in the coding rules has one row for
// each rule, with a known mark, and names only test files that exist.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const { REPO, RULES, read } = require("./helpers/rule-scan");

const MARKS = ["pointer", "syntax", "style", "nomenclature", "bug", "practice", "drift", "boundary", "unit", "hand"];
const LEVELS = ["fail", "warn", "none"];

/** A rule is a bold `ID —` paragraph, or a row of the module rules table. */
const definedRules = (text) => [
  ...[...text.matchAll(/^\*\*([A-Z]+-\d+a?) —/gm)].map((m) => m[1]),
  ...[...text.split("## Module Rules")[1].split("\n## ")[0].matchAll(/^\| (MOD-\d+) \|/gm)].map((m) => m[1]),
];

const checkRows = (text) =>
  [...text.split("\n## Rule Checks")[1].split("\n## ")[0].matchAll(/^\| ([A-Z]+-\d+a?) \| `(\w+)` \| (.+?) \| (\w+) \|$/gm)].map(
    ([, rule, mark, files, level]) => ({ rule, mark, level, files: [...files.matchAll(/`([^`]+)`/g)].map((m) => m[1]) }),
  );

/** @returns {string[]} Rules with no row, with two rows, or rows for no rule. */
function mismatches(defined, rows) {
  const listed = rows.map((row) => row.rule);
  return [
    ...defined.filter((rule) => !listed.includes(rule)).map((rule) => `${rule}: no row`),
    ...listed.filter((rule, i) => listed.indexOf(rule) !== i).map((rule) => `${rule}: two rows`),
    ...listed.filter((rule) => !defined.includes(rule)).map((rule) => `${rule}: a row, but no rule`),
  ];
}

const badRows = (rows) =>
  rows.filter(
    ({ mark, level, files }) =>
      !MARKS.includes(mark) ||
      !LEVELS.includes(level) ||
      (level === "none") !== (files.length === 0) ||
      files.some((file) => !fs.existsSync(path.join(REPO, "api", "tests", file))),
  );

describe(`${RULES}: Rule Checks (TEST-11)`, () => {
  const text = read(RULES);

  test("each rule has exactly one row", () => {
    const defined = definedRules(text);
    assert.ok(defined.length > 80, "The scan found too few rules.");
    assert.deepEqual(mismatches(defined, checkRows(text)), []);
  });

  test("each row has a known mark and level, and its test files exist", () => {
    assert.deepEqual(badRows(checkRows(text)).map((row) => row.rule), []);
  });
});

describe("rules: mark check can fail", () => {
  test("a missing, doubled or extra row is reported", () => {
    const row = (rule) => ({ rule });
    assert.deepEqual(mismatches(["A-1", "A-2"], [row("A-1"), row("A-1"), row("A-3")]).length, 3);
  });

  test("an unknown mark and a missing test file are reported", () => {
    assert.equal(badRows([{ mark: "magic", level: "none", files: [] }]).length, 1);
    assert.equal(badRows([{ mark: "bug", level: "fail", files: ["gone.test.js"] }]).length, 1);
  });
});
