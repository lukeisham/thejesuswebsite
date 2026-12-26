// Identifiers model tests — uses node:test + node:assert with an in-memory
// SQLite database. Tests create/read round-trip, publish filtering, ordering,
// and getAllPublished pagination (API-8).

const { test, describe, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");
const Module = require("module");
const { createTestDb } = require("./helpers/db");

// In-memory database with full schema + migrations applied.
const testDb = createTestDb();

// Mock the config module so identifiers.model requires our test DB.
const configPath = require.resolve(path.resolve(__dirname, "..", "config"));
Module._cache[configPath] = {
  id: configPath,
  filename: configPath,
  loaded: true,
  exports: testDb,
};

const identifiersModel = require("../models/identifiers.model");

// ── Helpers ─────────────────────────────────────────────────────────────────

function clearAll() {
  testDb.exec("DELETE FROM identifiers");
}

function seedIdentifier(overrides = {}) {
  return identifiersModel.create({
    isbn: overrides.isbn || "978-0-00-000000-0",
    isbn_book_title: overrides.isbn_book_title || "Test Book",
    published_draft: overrides.published_draft !== undefined ? overrides.published_draft : 1,
    ...overrides,
  });
}

// ── Module loading ──────────────────────────────────────────────────────────

describe("model: identifiers.model", () => {
  test("module requires cleanly", () => {
    assert.ok(typeof identifiersModel.getAllPublished === "function");
    assert.ok(typeof identifiersModel.getAllAdmin === "function");
    assert.ok(typeof identifiersModel.create === "function");
  });
});

// ── getAllPublished filtering and ordering ──────────────────────────────────

describe("identifiers: getAllPublished filtering and ordering", () => {
  beforeEach(clearAll);

  test("excludes draft identifiers", () => {
    seedIdentifier({ isbn_book_title: "Draft Book", published_draft: 0 });
    seedIdentifier({ isbn_book_title: "Published Book", published_draft: 1 });

    const results = identifiersModel.getAllPublished();
    const titles = results.map((r) => r.isbn_book_title);
    assert.ok(titles.includes("Published Book"));
    assert.ok(!titles.includes("Draft Book"));
  });

  test("orders by id DESC", () => {
    const first = seedIdentifier({ isbn_book_title: "First" });
    const second = seedIdentifier({ isbn_book_title: "Second" });

    const results = identifiersModel.getAllPublished();
    assert.equal(results[0].id, second.id);
    assert.equal(results[1].id, first.id);
  });
});

// ── Pagination (API-8) ──────────────────────────────────────────────────────

describe("identifiers: getAllPublished pagination", () => {
  beforeEach(clearAll);

  test("no page/limit returns a flat array (backward compatible)", () => {
    seedIdentifier({ isbn_book_title: "Book 1" });
    seedIdentifier({ isbn_book_title: "Book 2" });
    seedIdentifier({ isbn_book_title: "Book 3" });

    const result = identifiersModel.getAllPublished();
    assert.ok(Array.isArray(result));
    assert.equal(result.length, 3);
  });

  test("a bare getAllPublished returns at most 100 identifiers as a flat array", () => {
    for (let n = 1; n <= 101; n += 1) {
      seedIdentifier({ isbn_book_title: `Bulk Book ${n}` });
    }
    const result = identifiersModel.getAllPublished();
    assert.ok(Array.isArray(result));
    assert.equal(result.length, 100);
  });

  test("page/limit given returns the paginated envelope", () => {
    seedIdentifier({ isbn_book_title: "Book 1" });
    seedIdentifier({ isbn_book_title: "Book 2" });
    seedIdentifier({ isbn_book_title: "Book 3" });

    const result = identifiersModel.getAllPublished({ page: 1, limit: 2 });
    assert.deepStrictEqual(Object.keys(result).sort(), [
      "items",
      "limit",
      "page",
      "total",
      "totalPages",
    ]);
    assert.equal(result.items.length, 2);
    assert.equal(result.total, 3);
  });
});

// ── Manuscript registry columns ─────────────────────────────────────────────

describe("identifiers: manuscript registry columns", () => {
  beforeEach(clearAll);

  test("date and description round-trip through create, update and read", () => {
    const made = identifiersModel.create({
      manuscript_number: "P. Test 1",
      manuscript_title: "Test Codex",
      manuscript_date_display: "c. 100–150 AD",
      manuscript_date_start_year: 100,
      manuscript_date_end_year: 150,
      manuscript_description: "An invented codex.",
      published_draft: 1,
    });
    assert.equal(made.manuscript_date_display, "c. 100–150 AD");
    assert.equal(made.manuscript_date_start_year, 100);
    assert.equal(made.manuscript_date_end_year, 150);
    assert.equal(made.manuscript_description, "An invented codex.");
    assert.ok(!Object.hasOwn(made, "manuscript_number_key"));

    const updated = identifiersModel.update(made.id, {
      manuscript_date_display: "c. 200 BC",
      manuscript_date_start_year: -200,
      manuscript_date_end_year: null,
    });
    assert.equal(updated.manuscript_date_start_year, -200);
    assert.equal(updated.manuscript_date_end_year, null);
    assert.equal(identifiersModel.getById(made.id).manuscript_description, "An invented codex.");
  });

  test("the stored duplicate key follows the technical name", () => {
    const made = identifiersModel.create({ manuscript_number: "  ΟΣ  1 " });
    const keyOf = () =>
      testDb.prepare("SELECT manuscript_number_key FROM identifiers WHERE id = ?").get(made.id)
        .manuscript_number_key;
    assert.equal(keyOf(), "οσ 1");
    identifiersModel.update(made.id, { manuscript_number: "P. Test 2" });
    assert.equal(keyOf(), "p. test 2");
    identifiersModel.update(made.id, { manuscript_number: null });
    assert.equal(keyOf(), null);
  });

  test("a year of 0 and an end-before-start range are refused by the CHECKs", () => {
    assert.throws(() =>
      identifiersModel.create({
        manuscript_number: "Z1",
        manuscript_date_display: "year zero",
        manuscript_date_start_year: 0,
      }),
    );
    assert.throws(() =>
      identifiersModel.create({
        manuscript_number: "Z2",
        manuscript_date_display: "backwards",
        manuscript_date_start_year: 150,
        manuscript_date_end_year: 100,
      }),
    );
    assert.throws(() =>
      identifiersModel.create({
        manuscript_number: "Z3",
        manuscript_date_start_year: 100,
      }),
    );
  });

  test("IDENTIFIER_COLUMNS still equals ALL_COLUMNS", () => {
    const fs = require("node:fs");
    const columnsOf = (file, name) => {
      const source = fs.readFileSync(path.resolve(__dirname, "..", file), "utf8");
      const match = source.match(new RegExp(`${name} = (?:'|")([^'"]+)(?:'|")`));
      return match[1].split(", ").map((column) => column.replace(/^i\./, ""));
    };
    assert.deepStrictEqual(
      columnsOf("models/relations/junctions.js", "IDENTIFIER_COLUMNS"),
      columnsOf("models/identifiers.model.js", "ALL_COLUMNS"),
    );
  });
});

describe("identifiers: site numbers", () => {
  beforeEach(clearAll);

  test("keeps the ancient person IDs on create", () => {
    const ids = { wikidata_id: "Q0", trismegistos_person_number: "1", lgpn_id: "V1-1", pir_reference: "PIR X 0" };
    const created = identifiersModel.create(ids);
    for (const [field, value] of Object.entries(ids)) assert.equal(created[field], value);
  });

  test("keeps the VIAF, Chinese historical number, Trismegistos and ORCID IDs on create", () => {
    const ids = { viaf_number: "1", chinese_historical_number: "3", trismegistos_number: "2", orcid_id: "0000-0000-0000-0000" };
    const created = identifiersModel.create(ids);
    for (const [field, value] of Object.entries(ids)) assert.equal(created[field], value);
  });

  test("keeps the MEGA-Jordan number and the EAMENA ID on create", () => {
    const created = identifiersModel.create({
      mega_jordan_number: "2743",
      eamena_number: "EAMENA-0000001",
    });
    assert.equal(created.mega_jordan_number, "2743");
    assert.equal(created.eamena_number, "EAMENA-0000001");
  });
});
