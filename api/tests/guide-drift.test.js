// Smoke test for setup/scripts/guide-drift.js. It does not run the checks that the script runs.

const { test } = require("node:test");
const assert = require("node:assert/strict");
const { fingerprint, acceptable } = require("../../setup/scripts/guide-drift.js");

test("a fingerprint ignores file order and moves with the guide or the file list", () => {
  const first = fingerprint("# G", { name: "A" }, ["a.js", "b.js"]);
  assert.equal(fingerprint("# G", { name: "A" }, ["b.js", "a.js"]), first);
  assert.notEqual(fingerprint("# H", { name: "A" }, ["a.js", "b.js"]), first);
  assert.notEqual(fingerprint("# G", { name: "A" }, ["a.js"]), first);
});

test("a guide with a failure is not accepted", () => {
  const changed = ["setup/ARCHITECTURE/a.md", "setup/ARCHITECTURE/b.md"];
  const footprint = { name: "setup/ARCHITECTURE/a.md footprint: x", file: "guide-modules.test.js" };
  const row = { name: "row 1", file: "api/tests/guide-b.test.js" };
  assert.deepEqual(acceptable(changed, [footprint]), ["setup/ARCHITECTURE/b.md"]);
  assert.deepEqual(acceptable(changed, [row]), ["setup/ARCHITECTURE/a.md"]);
});

test("a failure that belongs to no guide blocks every guide", () => {
  const coverage = { name: "no file has two owners", file: "api/tests/guide-modules.test.js" };
  assert.deepEqual(acceptable(["setup/ARCHITECTURE/a.md"], [coverage]), []);
});
