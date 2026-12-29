// The PowerPoint file follows the show: written for a published show of picture
// slides only, and removed when that stops being true.

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const Module = require("node:module");
const { createTestDb } = require("./helpers/db");

function fake(id, exports) {
  const file = require.resolve(id);
  Module._cache[file] = { id: file, filename: file, loaded: true, exports };
}

fake("../config", createTestDb());
fake("../services/edge-purge", { purgePages: () => {} });
fake("../services/slide-deck", { buildSlideDeck: async ({ title }) => Buffer.from(title) });

const collectionModel = require("../models/collection.model");
const { writeCollectionDeck } = require("../services/collection-deck-writer");

const slide = { kind: "slide", image: "/assets/images/a.jpg", alt: "a", width: 2, height: 3, title: "A" };

test("writes the file for a show of slides and removes it after an unpublish", async () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "deck-"));
  const file = path.join(folder, "show.pptx");
  const made = collectionModel.create({ slug: "show", title: "Show", kind: "slideshow", published_draft: 1, items: [slide] });

  assert.deepEqual(await writeCollectionDeck("show", folder), { ok: true });
  assert.equal(fs.readFileSync(file, "utf8"), "Show");

  collectionModel.update(made.id, { published_draft: 0 });
  assert.deepEqual(await writeCollectionDeck("show", folder), { ok: true });
  assert.equal(fs.existsSync(file), false);
  fs.rmSync(folder, { recursive: true });
});

test("writes no file for a show with a text item, and refuses a slug with a path", async () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "deck-"));
  const body = { version: 1, blocks: [] };
  collectionModel.create({ slug: "mixed", title: "Mixed", kind: "slideshow", published_draft: 1, items: [slide, { kind: "text", body }] });
  await writeCollectionDeck("mixed", folder);
  assert.deepEqual(fs.readdirSync(folder), []);
  assert.equal((await writeCollectionDeck("../x", folder)).ok, false);
  fs.rmSync(folder, { recursive: true });
});
