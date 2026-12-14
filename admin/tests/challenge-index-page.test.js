// Run with: node --test admin/tests/challenge-index-page.test.js

const { test } = require("node:test");
const assert = require("node:assert/strict");
const { runPage } = require("./helpers/fake-challenge-page");

test("lists the challenges of its type in rank order", async () => {
  const page = await runPage("challenge-index-page.js", {
    kind: "academic",
    api: {
      get: [
        { id: 2, challenge_title: "Second", challenge_rank_number: 2 },
        { id: 1, challenge_title: "First", challenge_rank_number: 1 },
      ],
    },
  });
  assert.equal(page.calls[0].url, "/academic-challenges/admin");
  const titles = page.all().filter((n) => n.tag === "a").map((n) => n.textContent);
  assert.deepEqual(titles.filter((t) => t !== "Edit"), ["First", "Second"]);
});

test("shows why the list did not load", async () => {
  const page = await runPage("challenge-index-page.js", { api: { get: new Error("500") } });
  const error = page.all().find((n) => n.className === "admin-error");
  assert.equal(error.textContent, "Failed to load popular challenges: 500");
});
