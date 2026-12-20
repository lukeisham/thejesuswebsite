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
  assert.ok(!("published_draft" in page.calls[1].body));
});

test("Unpublish saves nothing, and Publish saves first", async () => {
  const page = await runPage("challenge-edit-page.js", { api: { get: { ...stored, published_draft: 1 } } });
  const button = page.all().find((n) => n.textContent === "Unpublish");
  button.fire("click");
  await flush();
  assert.deepEqual(page.calls.slice(1), [{ method: "unpublish", url: "popular-challenges/7" }]);

  button.fire("click");
  await flush();
  assert.deepEqual(page.calls.slice(2).map((call) => call.method), ["put", "publish"]);
});

test("shows why the challenge did not load", async () => {
  const page = await runPage("challenge-edit-page.js", { api: { get: new Error("404") } });
  const error = page.all().find((n) => n.className === "admin-error");
  assert.equal(error.textContent, "Failed to load popular challenge: 404");
});

const documentWith = (text) => ({
  version: 1,
  blocks: [{ type: "paragraph", content: [{ type: "text", text }] }],
});

test("a document summary and body save as JSON text with their format markers", async () => {
  const summary = documentWith("Summary text");
  const body = documentWith("Body text");
  const page = await runPage("challenge-edit-page.js", {
    api: { get: { ...stored,
      challenge_summary: JSON.stringify(summary), challenge_summary_format: "document",
      challenge_body: JSON.stringify(body), challenge_body_format: "document" } },
  });
  page.all().find((n) => n.textContent === "Save Changes").fire("click");
  await flush();
  assert.equal(page.calls[1].body.challenge_summary, JSON.stringify(summary));
  assert.equal(page.calls[1].body.challenge_summary_format, "document");
  assert.equal(page.calls[1].body.challenge_body, JSON.stringify(body));
  assert.equal(page.calls[1].body.challenge_body_format, "document");
});

test("an emptied document body sends null with the document marker", async () => {
  const page = await runPage("challenge-edit-page.js", {
    api: { get: { ...stored,
      challenge_body: JSON.stringify({ version: 1, blocks: [] }),
      challenge_body_format: "document" } },
  });
  page.all().find((n) => n.textContent === "Save Changes").fire("click");
  await flush();
  assert.equal(page.calls[1].body.challenge_body, null);
  assert.equal(page.calls[1].body.challenge_body_format, "document");
});

test("a Markdown body stays in its textarea and saves with its format unchanged", async () => {
  const page = await runPage("challenge-edit-page.js", {
    api: { get: { ...stored,
      challenge_summary: "Plain summary", challenge_summary_format: "markdown",
      challenge_body: "## Heading\n\nMarkdown body", challenge_body_format: "markdown" } },
  });
  const banners = page.all().filter((n) => String(n.textContent).startsWith("Not yet converted"));
  assert.equal(banners.length, 2);
  page.all().find((n) => n.textContent === "Save Changes").fire("click");
  await flush();
  assert.equal(page.calls[1].body.challenge_summary, "Plain summary");
  assert.equal(page.calls[1].body.challenge_summary_format, "markdown");
  assert.equal(page.calls[1].body.challenge_body, "## Heading\n\nMarkdown body");
  assert.equal(page.calls[1].body.challenge_body_format, "markdown");
});
