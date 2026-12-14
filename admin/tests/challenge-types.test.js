// Run with: node --test admin/tests/challenge-types.test.js

const { test } = require("node:test");
const assert = require("node:assert/strict");

const load = () => import("../debate/challenge-types.js");
const onPage = (challengeType) => {
  globalThis.document = { body: { dataset: { challengeType } } };
};

test("each page type names its own API resource", async () => {
  const { readChallengeType } = await load();
  onPage("popular");
  assert.equal(readChallengeType().resource, "popular-challenges");
  onPage("academic");
  assert.equal(readChallengeType().resource, "academic-challenges");
});

test("a page with no known type is refused", async () => {
  const { readChallengeType } = await load();
  onPage(undefined);
  assert.throws(readChallengeType, /data-challenge-type/);
});
