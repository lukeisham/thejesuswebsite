const { test } = require("node:test");
const assert = require("node:assert/strict");
const Database = require("better-sqlite3");
const { typoDistance, fuzzyMatch, registerFuzzyMatch } = require("../lib/fuzzy");

test("a typo or a half-typed word matches", () => {
  assert.equal(typoDistance("jerusalme", "jerusalem"), 1);
  assert.equal(typoDistance("nazar", "nazareth"), 0);
  assert.equal(fuzzyMatch("The Résurrection of Jesus", "resurection jes"), true);
});

test("short or unrelated words are not forgiven", () => {
  assert.equal(typoDistance("cat", "cut"), null);
  assert.equal(fuzzyMatch("The Resurrection of Jesus", "resurrection pilate"), false);
});

test("fuzzy_match is callable in SQL", () => {
  const db = new Database(":memory:");
  registerFuzzyMatch(db);
  registerFuzzyMatch(db);
  assert.equal(db.prepare("SELECT fuzzy_match('Codex Sinaiticus', 'sinaitcus')").pluck().get(), 1);
});
