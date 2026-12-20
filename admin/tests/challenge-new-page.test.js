// Run with: node --test admin/tests/challenge-new-page.test.js

const { test } = require("node:test");
const assert = require("node:assert/strict");
const { runPage } = require("./helpers/fake-challenge-page");

const flush = () => new Promise((resolve) => setImmediate(resolve));

test("a draft is posted to the resource of its type", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const page = await runPage("challenge-new-page.js", { kind: "academic", api: { post: { id: 9 } } });
  page.byId("challenge-title").value = "A title";
  page.byId("challenge-slug").value = "a-title";
  page.byId("btn-save-draft").fire("click");
  await flush();
  assert.equal(page.calls[0].url, "/academic-challenges");
  assert.equal(page.calls[0].body.published_draft, 0);
  t.mock.timers.tick(800);
  assert.equal(globalThis.window.location.href, "edit-[id].html?id=9");
});

test("Publish posts a published challenge and calls nothing else", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const page = await runPage("challenge-new-page.js", { api: { post: { id: 9 } } });
  page.byId("challenge-title").value = "A title";
  page.byId("challenge-slug").value = "a-title";
  page.byId("btn-publish").fire("click");
  await flush();
  assert.equal(page.calls.length, 1);
  assert.equal(page.calls[0].body.published_draft, 1);
});

test("an empty form is not posted", async () => {
  const page = await runPage("challenge-new-page.js");
  page.byId("btn-save-draft").fire("click");
  await flush();
  assert.equal(page.calls.length, 0);
  assert.equal(page.byId("title-error").textContent, "Title is required.");
});

const documentWith = (text) => ({
  version: 1,
  blocks: [{ type: "paragraph", content: [{ type: "text", text }] }],
});

test("document summary and body post as JSON text with their format markers", async () => {
  const page = await runPage("challenge-new-page.js", { api: { post: { id: 9 } } });
  page.byId("challenge-title").value = "A title";
  page.byId("challenge-slug").value = "a-title";
  page.byId("challenge-summary").richTextEditor.setValue(documentWith("Summary text"));
  page.byId("challenge-body").richTextEditor.setValue(documentWith("Body text"));
  page.byId("btn-save-draft").fire("click");
  await flush();
  assert.equal(page.calls[0].body.challenge_summary, JSON.stringify(documentWith("Summary text")));
  assert.equal(page.calls[0].body.challenge_summary_format, "document");
  assert.equal(page.calls[0].body.challenge_body, JSON.stringify(documentWith("Body text")));
  assert.equal(page.calls[0].body.challenge_body_format, "document");
});

test("an empty document is not posted as a summary or body", async () => {
  const page = await runPage("challenge-new-page.js", { api: { post: { id: 9 } } });
  page.byId("challenge-title").value = "A title";
  page.byId("challenge-slug").value = "a-title";
  page.byId("btn-save-draft").fire("click");
  await flush();
  assert.equal(page.calls[0].body.challenge_summary, undefined);
  assert.equal(page.calls[0].body.challenge_summary_format, undefined);
  assert.equal(page.calls[0].body.challenge_body, undefined);
  assert.equal(page.calls[0].body.challenge_body_format, undefined);
});
