// Run with: node --test admin/tests/challenge-edit-page.test.js

const { test } = require("node:test");
const assert = require("node:assert/strict");
const { runPage } = require("./helpers/fake-challenge-page");

const flush = () => new Promise((resolve) => setImmediate(resolve));
const stored = { challenge_title: "A title", slug: "a-title", published_draft: 0 };

test("a save sends the form to the record of its type", async () => {
  const page = await runPage("challenge-edit-page.js", { kind: "academic", api: { get: stored } });
  assert.equal(page.calls[0].url, "/academic-challenges/admin/7");
  page.all().find((n) => n.textContent === "Save Changes").fire("click");
  await flush();
  assert.equal(page.calls[1].method, "put");
  assert.equal(page.calls[1].url, "/academic-challenges/7");
  assert.equal(page.calls[1].body.slug, "a-title");
});

test("saving a published challenge rewrites its public page", async () => {
  const page = await runPage("challenge-edit-page.js", { api: { get: { ...stored, published_draft: 1 } } });
  page.all().find((n) => n.textContent === "Save Changes").fire("click");
  await flush();
  assert.deepEqual(page.calls[2], { method: "sync", url: "popular-challenges/7" });
});

test("shows why the challenge did not load", async () => {
  const page = await runPage("challenge-edit-page.js", { api: { get: new Error("404") } });
  const error = page.all().find((n) => n.className === "admin-error");
  assert.equal(error.textContent, "Failed to load popular challenge: 404");
});
