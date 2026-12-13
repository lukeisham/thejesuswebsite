// Challenge list for the response editors (admin/debate/challenge-list.js).
// Run with: node --test admin/tests/challenge-list.test.js

const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const Admin = require("../assets/js/admin.js");

// Runs the real classic script against the Admin object from admin.js. The
// script runs in this realm, so arrays it returns compare equal with deepStrictEqual.
const challengeListSource = fs.readFileSync(
  path.resolve(__dirname, "..", "debate", "challenge-list.js"),
  "utf8",
);
new Function("Admin", challengeListSource)(Admin);

/* ─────────────────────────────────────────────────────────────────────────────
   Admin.mergeChallenges (cross-type lookup helper, defined in challenge-list.js)
   ───────────────────────────────────────────────────────────────────────────── */

test("mergeChallenges tags popular items with type popular", function () {
  const popular = [{ id: 1, challenge_title: "Test" }];
  const result = Admin.mergeChallenges(popular, []);
  assert.strictEqual(result.length, 1);
  assert.strictEqual(result[0].type, "popular");
  assert.strictEqual(result[0].id, 1);
});

test("mergeChallenges tags academic items with type academic", function () {
  const academic = [{ id: 2, challenge_title: "Academic Test" }];
  const result = Admin.mergeChallenges([], academic);
  assert.strictEqual(result.length, 1);
  assert.strictEqual(result[0].type, "academic");
  assert.strictEqual(result[0].id, 2);
});

test("mergeChallenges merges both lists and preserves contents", function () {
  const popular = [{ id: 1, challenge_title: "Pop" }];
  const academic = [{ id: 2, challenge_title: "Acad" }];
  const result = Admin.mergeChallenges(popular, academic);
  assert.strictEqual(result.length, 2);
  assert.strictEqual(result[0].type, "popular");
  assert.strictEqual(result[0].challenge_title, "Pop");
  assert.strictEqual(result[1].type, "academic");
  assert.strictEqual(result[1].challenge_title, "Acad");
});

test("mergeChallenges with empty arrays returns empty array", function () {
  const result = Admin.mergeChallenges([], []);
  assert.strictEqual(Array.isArray(result), true);
  assert.strictEqual(result.length, 0);
});

test("mergeChallenges handles non-array inputs", function () {
  const result = Admin.mergeChallenges(null, undefined);
  assert.strictEqual(Array.isArray(result), true);
  assert.strictEqual(result.length, 0);
});

/* ─────────────────────────────────────────────────────────────────────────────
   Admin.getAllChallenges
   ───────────────────────────────────────────────────────────────────────────── */

// Both challenge admin routes send a plain array of drafts and published rows.
async function withApiGet(fakeGet, run) {
  const realGet = Admin.api.get;
  Admin.api.get = fakeGet;
  try {
    await run();
  } finally {
    Admin.api.get = realGet;
  }
}

test("getAllChallenges lists draft and published challenges of both kinds", async function () {
  const rows = {
    "/popular-challenges/admin": [{ id: 1, published_draft: 1 }],
    "/academic-challenges/admin": [{ id: 2, published_draft: 0 }],
  };
  await withApiGet(async (url) => rows[url] ?? [], async function () {
    const result = await Admin.getAllChallenges();
    assert.deepStrictEqual(
      result.map((c) => [c.id, c.type]),
      [[1, "popular"], [2, "academic"]],
    );
  });
});

test("getAllChallenges rejects when a request fails", async function () {
  await withApiGet(
    async () => {
      throw new Error("Request failed (500)");
    },
    async function () {
      await assert.rejects(Admin.getAllChallenges(), /500/);
    },
  );
});
