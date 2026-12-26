// Resource model tests — uses node:test + node:assert with an in-memory
// SQLite database. Tests getByListKey filtering/ordering, getByListKey
// pagination (API-8) and the grouped-summary shape of
// getAllPublishedByListKey.

const { test, describe, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");
const Module = require("module");
const { createTestDb } = require("./helpers/db");

// In-memory database with full schema + migrations applied.
const testDb = createTestDb();

// Mock the config module so resource.model requires our test DB.
const configPath = require.resolve(path.resolve(__dirname, "..", "config"));
Module._cache[configPath] = {
  id: configPath,
  filename: configPath,
  loaded: true,
  exports: testDb,
};

const resourceModel = require("../models/resource.model");
const ERRORS = require("../lib/error-codes");

// ── Helpers ─────────────────────────────────────────────────────────────────

function clearAll() {
  testDb.exec("DELETE FROM resources");
}

function seedResource(overrides = {}) {
  return resourceModel.create({
    list_key: overrides.list_key || "parables",
    resource_title: overrides.resource_title || "Test Resource",
    resource_url: overrides.resource_url || "https://example.com",
    sort_order: overrides.sort_order !== undefined ? overrides.sort_order : 0,
    published_draft: overrides.published_draft !== undefined ? overrides.published_draft : 1,
    in_holding_pen: overrides.in_holding_pen !== undefined ? overrides.in_holding_pen : 0,
    ...overrides,
  });
}

// ── Module loading ──────────────────────────────────────────────────────────

describe("model: resource.model", () => {
  test("module requires cleanly", () => {
    assert.ok(typeof resourceModel.getByListKey === "function");
    assert.ok(typeof resourceModel.getAllPublishedByListKey === "function");
  });
});

// ── Bible order ─────────────────────────────────────────────────────────────

describe("resource: lists are in Bible order", () => {
  beforeEach(() => {
    clearAll();
    testDb.exec("DELETE FROM evidence");
  });

  function seedLinked(title, verse, sortOrder, group = null, list = "people") {
    const { lastInsertRowid } = testDb
      .prepare("INSERT INTO evidence (title, slug, primary_verse, published_draft, people_group) VALUES (?, ?, ?, 1, ?)")
      .run(title, title.toLowerCase(), verse, group);
    testDb
      .prepare("INSERT INTO resources (list_key, resource_title, published_draft, evidence_id, sort_order) VALUES (?, ?, 1, ?, ?)")
      .run(list, title, lastInsertRowid, sortOrder);
  }

  const titles = (rows) => rows.map((row) => row.resource_title);

  test("sorts Objects under each stored heading", () => {
    seedLinked("Cross", "John 19:17", 1, null, "objects");
    seedResource({ list_key: "objects", resource_title: "Stored heading", item_type: "subheading", sort_order: 2 });
    seedLinked("Jar", "John 2:6", 3, null, "objects");

    assert.deepStrictEqual(titles(resourceModel.getByListKey("objects")), ["Cross", "Stored heading", "Jar"]);
  });

  test("builds the People headings from each record, not the stored rows", () => {
    seedResource({ list_key: "people", resource_title: "Stored heading", item_type: "subheading" });
    seedLinked("Healed", "Matthew 8:3", 1, "healed");
    seedLinked("Joseph", "Matthew 1:18", 2, "family-and-birth");
    seedLinked("Mary", "Matthew 1:16", 3, "family-and-birth");
    seedLinked("Ungrouped", "John 1:1", 4);

    assert.deepStrictEqual(titles(resourceModel.getByListKey("people")),
      ["Ungrouped", "Family and birth", "Mary", "Joseph", "The healed", "Healed"]);
  });

  test("sorts by book, chapter and verse under each subheading", () => {
    seedResource({ list_key: "parables", resource_title: "Group 1", item_type: "subheading", sort_order: 0 });
    seedLinked("None", null, 1, null, "parables");
    seedLinked("John", "John 1:1", 2, null, "parables");
    seedLinked("Ten", "Matthew 10:1", 3, null, "parables");
    seedLinked("Two", "Matthew 2:11", 4, null, "parables");
    seedResource({ list_key: "parables", resource_title: "Group 2", item_type: "subheading", sort_order: 5 });
    seedLinked("Genesis", "Gen. 3:15", 6, null, "parables");

    assert.deepStrictEqual(titles(resourceModel.getByListKey("parables")),
      ["Group 1", "Two", "Ten", "John", "None", "Group 2", "Genesis"]);
    assert.deepStrictEqual(titles(resourceModel.getByListKey("parables", { page: 1, limit: 2 }).items),
      ["Group 1", "Two"]);
  });
});

// ── getByListKey filtering and ordering ─────────────────────────────────────

describe("resource: getByListKey filtering and ordering", () => {
  beforeEach(clearAll);

  test("returns only the requested list_key, published, not parked", () => {
    seedResource({ list_key: "parables", resource_title: "Parable 1" });
    seedResource({ list_key: "people", resource_title: "Person 1" });
    seedResource({ list_key: "parables", resource_title: "Draft Parable", published_draft: 0 });
    seedResource({ list_key: "parables", resource_title: "Parked Parable", in_holding_pen: 1 });

    const results = resourceModel.getByListKey("parables");
    const titles = results.map((r) => r.resource_title);
    assert.ok(titles.includes("Parable 1"));
    assert.ok(!titles.includes("Person 1"));
    assert.ok(!titles.includes("Draft Parable"));
    assert.ok(!titles.includes("Parked Parable"));
  });

  test("rows with no verse keep the stored order", () => {
    seedResource({ list_key: "parables", resource_title: "Second", sort_order: 2 });
    seedResource({ list_key: "parables", resource_title: "First", sort_order: 1 });

    const results = resourceModel.getByListKey("parables");
    assert.deepStrictEqual(
      results.map((r) => r.resource_title),
      ["First", "Second"],
    );
  });

  test("returns an empty array for an unrecognized list_key", () => {
    assert.deepStrictEqual(resourceModel.getByListKey("not-a-real-list"), []);
  });
});

// ── Pagination (API-8) ──────────────────────────────────────────────────────

describe("resource: getByListKey pagination", () => {
  beforeEach(clearAll);

  test("no page/limit returns a flat array (backward compatible)", () => {
    seedResource({ list_key: "parables", resource_title: "R1", sort_order: 1 });
    seedResource({ list_key: "parables", resource_title: "R2", sort_order: 2 });
    seedResource({ list_key: "parables", resource_title: "R3", sort_order: 3 });

    const result = resourceModel.getByListKey("parables");
    assert.ok(Array.isArray(result));
    assert.equal(result.length, 3);
  });

  test("page/limit given returns the paginated envelope, scoped to list_key", () => {
    seedResource({ list_key: "parables", resource_title: "R1", sort_order: 1 });
    seedResource({ list_key: "parables", resource_title: "R2", sort_order: 2 });
    seedResource({ list_key: "parables", resource_title: "R3", sort_order: 3 });
    seedResource({ list_key: "people", resource_title: "Person 1" });

    const result = resourceModel.getByListKey("parables", { page: 1, limit: 2 });
    assert.deepStrictEqual(Object.keys(result).sort(), [
      "items",
      "limit",
      "page",
      "total",
      "totalPages",
    ]);
    assert.equal(result.items.length, 2);
    // total counts only the 3 "parables" rows, not the "people" row.
    assert.equal(result.total, 3);
  });

  test("an unrecognized list_key returns [] regardless of page/limit", () => {
    assert.deepStrictEqual(resourceModel.getByListKey("not-a-real-list", { page: 1, limit: 2 }), []);
  });
});

// ── getAllPublishedByListKey (untouched by API-8) ───────────────────────────

describe("resource: getAllPublishedByListKey grouped-summary shape", () => {
  beforeEach(clearAll);

  test("returns grouped summary rows, not per-resource items", () => {
    seedResource({ list_key: "parables", resource_title: "R1" });
    seedResource({ list_key: "parables", resource_title: "R2" });
    seedResource({ list_key: "people", resource_title: "Person 1" });

    const results = resourceModel.getAllPublishedByListKey();
    assert.ok(Array.isArray(results));

    const parablesGroup = results.find((r) => r.list_key === "parables");
    assert.ok(parablesGroup);
    assert.equal(parablesGroup.count, 2);
    assert.ok(Object.hasOwn(parablesGroup, "resource_ids"));

    const peopleGroup = results.find((r) => r.list_key === "people");
    assert.ok(peopleGroup);
    assert.equal(peopleGroup.count, 1);
  });
});

// ── Rows linked to an evidence record ───────────────────────────────────────

function seedEvidence(published = 1) {
  const result = testDb
    .prepare("INSERT INTO evidence (title, slug, published_draft) VALUES ('Old Title', 'old-slug', ?)")
    .run(published);
  return testDb.prepare("SELECT id, title, slug, published_draft FROM evidence WHERE id = ?").get(result.lastInsertRowid);
}

const rowsOf = (listKey) => resourceModel.getByListKeyAdmin(listKey);

describe("resource: rows linked to an evidence record", () => {
  test("a public list row carries its record's two verses, and an unlinked row none", () => {
    clearAll();
    testDb.exec("DELETE FROM evidence");
    const { lastInsertRowid: id } = testDb
      .prepare("INSERT INTO evidence (title, slug, primary_verse, secondary_verse, published_draft) VALUES ('Verse record', 'verse-record', 'Psalm 1:1', 'Matthew 2:6', 1)")
      .run();
    resourceModel.setEvidenceLists({ id, title: "Verse record", slug: "verse-record", published_draft: 1 }, ["miracles"]);
    resourceModel.create({ list_key: "miracles", resource_title: "Plain", sort_order: 9, published_draft: 1 });

    const verses = resourceModel.getByListKey("miracles").map((row) => [row.primary_verse, row.secondary_verse]);
    assert.deepStrictEqual(verses, [
      ["Psalm 1:1", "Matthew 2:6"],
      [null, null],
    ]);
  });

  beforeEach(() => {
    clearAll();
    testDb.exec("DELETE FROM evidence");
  });

  test("each list gets one row at its end, and saving again keeps the row", () => {
    seedResource({ list_key: "ot-verses", sort_order: 4 });
    const evidence = seedEvidence();

    resourceModel.setEvidenceLists(evidence, ["ot-verses", "miracles"]);
    const [, linked] = rowsOf("ot-verses");
    assert.equal(linked.sort_order, 5);
    assert.equal(linked.resource_url, "/evidence/old-slug");

    resourceModel.setEvidenceLists(evidence, ["ot-verses"]);
    assert.equal(rowsOf("ot-verses")[1].id, linked.id);
    assert.deepStrictEqual(resourceModel.getListKeysForEvidence(evidence.id), ["ot-verses"]);
  });

  test("title, slug and publish state follow the record", () => {
    const evidence = seedEvidence();
    resourceModel.setEvidenceLists(evidence, ["miracles"]);

    testDb.prepare("UPDATE evidence SET title = 'New Title', slug = 'new-slug' WHERE id = ?").run(evidence.id);
    const [row] = resourceModel.getByListKey("miracles");
    assert.equal(row.resource_title, "New Title");
    assert.equal(row.resource_url, "/evidence/new-slug");

    testDb.prepare("UPDATE evidence SET published_draft = 0 WHERE id = ?").run(evidence.id);
    assert.deepStrictEqual(resourceModel.getByListKey("miracles"), []);
  });

  test("an edit of the row keeps the record's values", () => {
    resourceModel.setEvidenceLists(seedEvidence(0), ["miracles"]);
    const [row] = rowsOf("miracles");

    const updated = resourceModel.update(row.id, {
      resource_title: "Typed",
      published_draft: 1,
      resource_description: "A note",
    });
    assert.equal(updated.resource_title, "Old Title");
    assert.equal(updated.published_draft, 0);
    assert.equal(updated.resource_description, "A note");
  });

  test("a move onto a list that holds the record is refused", () => {
    resourceModel.setEvidenceLists(seedEvidence(), ["miracles", "events"]);
    const [row] = rowsOf("miracles");
    assert.throws(() => resourceModel.update(row.id, { list_key: "events" }), { code: "E-INPUT-044" });
  });

  test("an evidence save never creates a manual manuscripts row", () => {
    testDb.exec("DELETE FROM evidence");
    const evidence = seedEvidence();
    resourceModel.setEvidenceLists(evidence, ["manuscripts", "miracles"]);
    assert.deepStrictEqual(rowsOf("manuscripts"), []);
    assert.deepStrictEqual(resourceModel.getListKeysForEvidence(evidence.id), ["miracles"]);
  });

  test("deleting the record removes its rows", () => {
    const evidence = seedEvidence();
    resourceModel.setEvidenceLists(evidence, ["miracles"]);
    testDb.prepare("DELETE FROM evidence WHERE id = ?").run(evidence.id);
    assert.deepStrictEqual(rowsOf("miracles"), []);
  });
});

// ── Manual manuscripts rows are refused ─────────────────────────────────────

describe("resource: manual manuscripts rows", () => {
  beforeEach(clearAll);

  const seedManualRow = (published = 0) =>
    testDb
      .prepare(
        "INSERT INTO resources (list_key, resource_title, sort_order, published_draft) VALUES ('manuscripts', 'Legacy', 0, ?)",
      )
      .run(published).lastInsertRowid;

  test("creating a manuscripts row is refused, other lists still create", () => {
    assert.throws(
      () => resourceModel.create({ list_key: "manuscripts", resource_title: "New" }),
      (err) => err.code === "E-INPUT-035",
    );
    assert.ok(resourceModel.create({ list_key: "people", resource_title: "Person" }).id);
  });

  test("moving a row into manuscripts and publishing a manual row are refused", () => {
    const person = seedResource({ list_key: "people" });
    assert.throws(
      () => resourceModel.update(person.id, { list_key: "manuscripts" }),
      (err) => err.code === "E-INPUT-035",
    );

    const manualId = seedManualRow(0);
    assert.throws(
      () => resourceModel.update(manualId, { published_draft: 1 }),
      (err) => err.code === "E-INPUT-035",
    );
    assert.equal(resourceModel.getById(manualId).published_draft, 0);
  });

  test("existing manuscripts rows stay readable and editable as drafts", () => {
    const manualId = seedManualRow(0);
    assert.deepStrictEqual(
      resourceModel.getByListKeyAdmin("manuscripts").map((row) => row.id),
      [manualId],
    );
    const edited = resourceModel.update(manualId, { resource_title: "Legacy renamed" });
    assert.equal(edited.resource_title, "Legacy renamed");
  });

  test("a published manual row leaves the public summary and can be unpublished", () => {
    const manualId = seedManualRow(1);
    seedResource({ list_key: "people", published_draft: 1 });
    const grouped = resourceModel.getAllPublishedByListKey();
    assert.ok(!grouped.some((group) => group.list_key === "manuscripts"));
    assert.ok(grouped.some((group) => group.list_key === "people"));

    const unpublished = resourceModel.update(manualId, { published_draft: 0 });
    assert.equal(unpublished.published_draft, 0);
  });

  test("manuscripts stays a valid legacy list key", () => {
    assert.ok(resourceModel.VALID_LIST_KEYS.includes("manuscripts"));
  });
});

function seedPlaceEvidence(title, slug, { category = "places", published = 1 } = {}) {
  const result = testDb
    .prepare(
      "INSERT INTO evidence (title, slug, gospel_category, published_draft) VALUES (?, ?, ?, ?)",
    )
    .run(title, slug, category, published);
  return testDb
    .prepare("SELECT id, title, slug, published_draft FROM evidence WHERE id = ?")
    .get(result.lastInsertRowid);
}

function linkPlaceIdentifier(evidenceId, number, published = 1) {
  const result = testDb
    .prepare("INSERT INTO identifiers (pleiades_number, published_draft) VALUES (?, ?)")
    .run(number, published);
  testDb
    .prepare("INSERT INTO evidence_identifiers (evidence_id, identifier_id) VALUES (?, ?)")
    .run(evidenceId, result.lastInsertRowid);
}

function pinPlaceEvidence(evidenceId, mapKeys) {
  testDb
    .prepare("INSERT INTO place_pins (evidence_id, lat, lng, map_keys) VALUES (?, 32.8, 35.5, ?)")
    .run(evidenceId, mapKeys);
}

describe("resource: the Places list is the place records", () => {
  beforeEach(() => {
    clearAll();
    testDb.exec("DELETE FROM evidence");
    testDb.exec("DELETE FROM identifiers");
  });

  test("lists each published place record, with or without a Pleiades number", () => {
    const pinned = seedPlaceEvidence("Pinned place", "pinned-place");
    linkPlaceIdentifier(pinned.id, "Pleiades identifier 12345  ");
    pinPlaceEvidence(pinned.id, "judea,levant");
    seedPlaceEvidence("Unnumbered place", "unnumbered-place");
    seedPlaceEvidence("Wrong category", "wrong-category", { category: "people" });
    seedPlaceEvidence("Draft place", "draft-place", { published: 0 });
    testDb
      .prepare("INSERT INTO resources (list_key, resource_title, published_draft) VALUES ('places', 'Old manual row', 1)")
      .run();

    const rows = resourceModel.getByListKey("places");
    assert.deepStrictEqual(
      rows.map((row) => [row.resource_title, row.pleiades_number, row.map_keys, row.record_url]),
      [
        ["Pinned place", "12345", "levant,judea", "/evidence/pinned-place"],
        ["Unnumbered place", null, "", "/evidence/unnumbered-place"],
      ],
    );
    const page = resourceModel.getByListKey("places", { page: 2, limit: 1 });
    assert.equal(page.total, 2);
    assert.equal(page.items[0].resource_title, "Unnumbered place");
  });

  test("a manual Places row is refused, and a record gets no linked row", () => {
    assert.throws(
      () => resourceModel.create({ list_key: "places", resource_title: "Manual label" }),
      { code: ERRORS.INVALID_LIST_KEY.code },
    );
    const evidence = seedPlaceEvidence("Linked place", "linked-place");
    resourceModel.setEvidenceLists(evidence, ["places"]);
    assert.deepStrictEqual(resourceModel.getByListKeyAdmin("places"), []);
  });
});
