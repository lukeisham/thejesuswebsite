// Manuscripts model tests — chronological order, published-only filtering,
// links, mention/linked counts, duplicate refusal and guarded delete,
// against an in-memory database from schema.sql with invented fixtures.

const { test, describe, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");
const Module = require("module");
const { createTestDb } = require("./helpers/db");

const testDb = createTestDb();
const configPath = require.resolve(path.resolve(__dirname, "..", "config"));
Module._cache[configPath] = {
  id: configPath,
  filename: configPath,
  loaded: true,
  exports: testDb,
};

const manuscriptsModel = require("../models/manuscripts.model");

function clearAll() {
  testDb.exec(
    "DELETE FROM evidence_identifiers; DELETE FROM blog_post_identifiers;" +
      "DELETE FROM evidence; DELETE FROM blog_posts; DELETE FROM identifier_links;" +
      "DELETE FROM challenge_identifiers; DELETE FROM challenges;" +
      "DELETE FROM identifiers",
  );
}

function seed(overrides = {}) {
  const created = manuscriptsModel.createManuscript({
    common_name: overrides.common_name ?? null,
    technical_name: overrides.technical_name ?? null,
    location: overrides.location ?? null,
    date_display: overrides.date_display ?? null,
    date_start_year: overrides.date_start_year ?? null,
    date_end_year: overrides.date_end_year ?? null,
    description: overrides.description ?? null,
    links: overrides.links ?? [],
    csntm_id: overrides.csntm_id ?? null,
    dss_id: overrides.dss_id ?? null,
  });
  if (overrides.published) {
    testDb.prepare("UPDATE identifiers SET published_draft = 1 WHERE id = ?").run(created.id);
  }
  return manuscriptsModel.getManuscriptById(created.id);
}

describe("manuscripts model: normalisation", () => {
  test("trims, collapses whitespace, case-folds and folds final sigma", () => {
    assert.equal(
      manuscriptsModel.normalizeTechnicalName("  P.  Oxy.\t123 "),
      "p. oxy. 123",
    );
    assert.equal(manuscriptsModel.normalizeTechnicalName("ΟΣ"), "οσ");
    assert.equal(manuscriptsModel.normalizeTechnicalName("ος"), "οσ");
    assert.equal(manuscriptsModel.normalizeTechnicalName("   "), null);
    assert.equal(manuscriptsModel.normalizeTechnicalName(null), null);
  });
});

describe("manuscripts model: chronological published list", () => {
  beforeEach(clearAll);

  test("orders BC, ranges, same-start, name tie-break and undated last", () => {
    seed({ common_name: "Undated", technical_name: "U1", published: true });
    seed({
      common_name: "Later range", technical_name: "R2", published: true,
      date_display: "c. 100–200 AD", date_start_year: 100, date_end_year: 200,
    });
    seed({
      common_name: "BC scroll", technical_name: "B1", published: true,
      date_display: "c. 200 BC", date_start_year: -200,
    });
    seed({
      common_name: "Early range", technical_name: "R1", published: true,
      date_display: "c. 100–150 AD", date_start_year: 100, date_end_year: 150,
    });
    seed({
      common_name: "Beta", technical_name: "N2", published: true,
      date_display: "c. 50 AD", date_start_year: 50,
    });
    seed({
      common_name: "Alpha", technical_name: "N1", published: true,
      date_display: "c. 50 AD", date_start_year: 50,
    });
    seed({ common_name: "Draft", technical_name: "D1", date_display: "c. 1 AD", date_start_year: 1 });

    const result = manuscriptsModel.getPublishedManuscripts();
    assert.deepStrictEqual(
      result.items.map((item) => item.common_name),
      ["BC scroll", "Alpha", "Beta", "Early range", "Later range", "Undated"],
    );
    assert.equal(result.total, 6);
    assert.equal(result.page, 1);
    assert.ok(!Object.hasOwn(result.items[0], "published_draft"));
  });

  test("pagination bounds the list and keeps the order", () => {
    for (let n = 5; n >= 1; n -= 1) {
      seed({
        technical_name: `T${n}`, published: true,
        date_display: `c. ${n * 10} AD`, date_start_year: n * 10,
      });
    }
    const page = manuscriptsModel.getPublishedManuscripts({ page: 2, limit: 2 });
    assert.deepStrictEqual(page.items.map((i) => i.technical_name), ["T3", "T4"]);
    assert.equal(page.total, 5);
    assert.equal(page.totalPages, 3);
  });

  test("links come back in sort order, and a reorder stays contiguous", () => {
    const made = seed({
      technical_name: "L1", published: true,
      links: [
        { label: "Second", url: "https://example.com/second" },
        { label: "First", url: "https://example.com/first" },
      ],
    });
    assert.deepStrictEqual(
      manuscriptsModel.getPublishedManuscripts().items[0].links.map((l) => l.label),
      ["Second", "First"],
    );

    manuscriptsModel.updateManuscript(made.id, {
      technical_name: "L1",
      links: [
        { label: "First", url: "https://example.com/first" },
        { label: "Second", url: "https://example.com/second" },
        { label: "Third", url: "https://example.com/third" },
      ],
    });
    const rows = testDb
      .prepare("SELECT label, sort_order FROM identifier_links WHERE identifier_id = ? ORDER BY sort_order")
      .all(made.id);
    assert.deepStrictEqual(rows, [
      { label: "First", sort_order: 0 },
      { label: "Second", sort_order: 1 },
      { label: "Third", sort_order: 2 },
    ]);
  });
});

describe("manuscripts model: admin list, counts and filters", () => {
  beforeEach(clearAll);

  test("mention count spans body columns and linked count spans junctions", () => {
    const cited = seed({ common_name: "Cited", technical_name: "C1", published: true });
    seed({ common_name: "Quiet", technical_name: "Q1" });

    const evidenceId = testDb
      .prepare("INSERT INTO evidence (title, slug, description, published_draft) VALUES ('E', 'e', ?, 1)")
      .run(`See [id:${cited.id}] and again [id:${cited.id}].`).lastInsertRowid;
    const blogId = testDb
      .prepare("INSERT INTO blog_posts (slug, blog_title, blog_content, published_draft) VALUES ('b', 'B', ?, 1)")
      .run(`Also [id:${cited.id}].`).lastInsertRowid;
    testDb.prepare("INSERT INTO evidence_identifiers (evidence_id, identifier_id) VALUES (?, ?)").run(evidenceId, cited.id);
    testDb.prepare("INSERT INTO blog_post_identifiers (blog_post_id, identifier_id) VALUES (?, ?)").run(blogId, cited.id);

    const admin = manuscriptsModel.getAdminManuscripts();
    const row = admin.items.find((item) => item.id === cited.id);
    assert.equal(row.mention_count, 3);
    assert.equal(row.linked_count, 2);
    assert.equal(row.published_draft, 1);

    const never = manuscriptsModel.getAdminManuscripts({ filter: "never-mentioned" });
    assert.deepStrictEqual(never.items.map((i) => i.common_name), ["Quiet"]);
    const drafts = manuscriptsModel.getAdminManuscripts({ filter: "draft" });
    assert.deepStrictEqual(drafts.items.map((i) => i.common_name), ["Quiet"]);
    const missingDate = manuscriptsModel.getAdminManuscripts({ filter: "missing-date" });
    assert.equal(missingDate.total, 2);
    const search = manuscriptsModel.getAdminManuscripts({ search: "cited" });
    assert.deepStrictEqual(search.items.map((i) => i.common_name), ["Cited"]);
  });

  test("an identifier node in a rich-text body counts as a mention", () => {
    const cited = seed({ common_name: "Cited", technical_name: "C1" });
    const node = { type: "identifier", identifierId: cited.id };
    const body = JSON.stringify({
      version: 1,
      blocks: [
        { type: "paragraph", content: [node, { type: "text", text: `and [id:${cited.id}]` }] },
        { type: "bulletList", items: [[node]] },
      ],
    });
    testDb.prepare("INSERT INTO evidence (title, slug, description) VALUES ('E', 'e', ?)").run(body);

    assert.equal(manuscriptsModel.getCounts(cited.id).mention_count, 3);
    assert.equal(manuscriptsModel.getAdminManuscripts({ filter: "never-mentioned" }).total, 0);
  });

  test("a challenge summary citation counts as a mention but not as a link", () => {
    const cited = seed({ common_name: "Cited", technical_name: "C1", published: true });
    const node = { type: "identifier", identifierId: cited.id };
    const summary = JSON.stringify({
      version: 1,
      blocks: [{ type: "paragraph", content: [node, { type: "text", text: `and [id:${cited.id}]` }] }],
    });
    testDb
      .prepare("INSERT INTO challenges (slug, challenge_title, challenge_summary, published_draft) VALUES ('c', 'C', ?, 1)")
      .run(summary);

    assert.equal(manuscriptsModel.getCounts(cited.id).mention_count, 2);
    assert.equal(manuscriptsModel.getCounts(cited.id).linked_count, 0);
    assert.equal(manuscriptsModel.getAdminManuscripts({ filter: "never-mentioned" }).total, 0);
    assert.equal(manuscriptsModel.getPublishedManuscripts({ minCitations: 1 }).total, 0);
  });

  test("a challenge summary citation and its junction row count once as a link", () => {
    const cited = seed({ common_name: "Cited", technical_name: "C1" });
    const challengeId = testDb
      .prepare("INSERT INTO challenges (slug, challenge_title, challenge_summary, published_draft) VALUES ('c', 'C', ?, 1)")
      .run(JSON.stringify({ version: 1, blocks: [{ type: "paragraph", content: [{ type: "identifier", identifierId: cited.id }] }] }))
      .lastInsertRowid;
    testDb.prepare("INSERT INTO challenge_identifiers (challenge_id, identifier_id) VALUES (?, ?)").run(challengeId, cited.id);

    const counts = manuscriptsModel.getCounts(cited.id);
    assert.equal(counts.mention_count, 1);
    assert.equal(counts.linked_count, 1);
  });

  test("library IDs read back, and either one counts as a webpage", () => {
    const saved = seed({ technical_name: "L1", csntm_id: "MNTGRCP52" });
    seed({ technical_name: "L2", dss_id: "4Q521-1" });
    assert.equal(saved.csntm_id, "MNTGRCP52");
    assert.equal(saved.dss_id, null);
    assert.deepEqual(manuscriptsModel.getAdminManuscripts({ filter: "no-webpage" }).items, []);
  });

  test("no-webpage and missing-location filters", () => {
    seed({ technical_name: "W1", location: "(Library, City, Country)", links: [{ label: "Webpage", url: "https://example.com/w1" }] });
    seed({ technical_name: "W2" });
    assert.deepStrictEqual(
      manuscriptsModel.getAdminManuscripts({ filter: "no-webpage" }).items.map((i) => i.technical_name),
      ["W2"],
    );
    assert.deepStrictEqual(
      manuscriptsModel.getAdminManuscripts({ filter: "missing-location" }).items.map((i) => i.technical_name),
      ["W2"],
    );
  });
});

describe("manuscripts model: public search filters", () => {
  beforeEach(clearAll);

  const names = (filters) =>
    manuscriptsModel.getPublishedManuscripts(filters).items.map((item) => item.common_name);

  test("type, years, location and citation count each narrow the list", () => {
    const early = seed({
      common_name: "Early", technical_name: "E1", published: true, location: "Invented Library, Town",
      date_display: "c. 90–110 AD", date_start_year: 90, date_end_year: 110,
    });
    seed({ common_name: "Undated", technical_name: "U1", published: true, location: "100% Museum" });
    testDb.prepare("UPDATE identifiers SET manuscript_type = 'papyrus' WHERE id = ?").run(early.id);
    const published = testDb
      .prepare("INSERT INTO evidence (title, slug, published_draft) VALUES ('P', 'p', 1)")
      .run().lastInsertRowid;
    const draft = testDb
      .prepare("INSERT INTO blog_posts (slug, blog_title, published_draft) VALUES ('d', 'D', 0)")
      .run().lastInsertRowid;
    testDb.prepare("INSERT INTO evidence_identifiers (evidence_id, identifier_id) VALUES (?, ?)").run(published, early.id);
    testDb.prepare("INSERT INTO blog_post_identifiers (blog_post_id, identifier_id) VALUES (?, ?)").run(draft, early.id);

    assert.deepEqual(names({ type: "papyrus" }), ["Early"]);
    assert.deepEqual(names({ fromYear: 101, toYear: 200 }), ["Early"]);
    assert.deepEqual(names({ fromYear: 201, toYear: 300 }), []);
    assert.deepEqual(names({ location: "town" }), ["Early"]);
    assert.deepEqual(names({ location: "0%" }), ["Undated"]);
    assert.deepEqual(names({ minCitations: 1 }), ["Early"]);
    assert.deepEqual(names({ minCitations: 2 }), [], "a draft citation does not count");

    // The attached record also names it, and must still count once.
    testDb.prepare("UPDATE evidence SET description_plain = 'See Early.' WHERE id = ?").run(published);
    testDb
      .prepare("INSERT INTO blog_posts (slug, blog_title, blog_content_plain, published_draft) VALUES ('n', 'N', 'Read E1, not E10 or Earlyish.', 1)")
      .run();
    testDb
      .prepare("INSERT INTO blog_posts (slug, blog_title, blog_content_plain, published_draft) VALUES ('x', 'X', 'E10 and Earlyish only.', 1)")
      .run();
    assert.deepEqual(names({ minCitations: 2 }), ["Early"]);
    assert.deepEqual(names({ minCitations: 3 }), []);
    assert.equal(manuscriptsModel.getPublishedManuscripts({ type: "papyrus" }).total, 1);
  });
});

describe("manuscripts model: writes", () => {
  beforeEach(clearAll);

  test("create is a draft and maintains the normalised key", () => {
    const made = seed({ technical_name: "  P. Oxy.  123 " });
    assert.equal(made.published_draft, 0);
    const row = testDb
      .prepare("SELECT manuscript_number_key FROM identifiers WHERE id = ?")
      .get(made.id);
    assert.equal(row.manuscript_number_key, "p. oxy. 123");
  });

  test("a duplicate normalised technical name is refused, self is not", () => {
    const made = seed({ technical_name: "ΟΣ 1" });
    assert.throws(
      () => seed({ technical_name: "ος  1" }),
      (err) => err.code === "E-INPUT-048" && err.field === "technical_name",
    );
    const updated = manuscriptsModel.updateManuscript(made.id, { technical_name: "ΟΣ 1" });
    assert.equal(updated.id, made.id);
  });

  test("update of a non-manuscript identifier returns undefined", () => {
    const id = testDb
      .prepare("INSERT INTO identifiers (title) VALUES ('A book')")
      .run().lastInsertRowid;
    assert.equal(manuscriptsModel.updateManuscript(id, { technical_name: "X1" }), undefined);
    assert.equal(manuscriptsModel.removeManuscript(id), false);
  });

  test("delete is refused while mentioned or linked, with counts", () => {
    const made = seed({ technical_name: "M1" });
    const evidenceId = testDb
      .prepare("INSERT INTO evidence (title, slug, description, published_draft) VALUES ('E', 'e2', ?, 1)")
      .run(`Cites [id:${made.id}].`).lastInsertRowid;
    testDb.prepare("INSERT INTO evidence_identifiers (evidence_id, identifier_id) VALUES (?, ?)").run(evidenceId, made.id);

    assert.throws(
      () => manuscriptsModel.removeManuscript(made.id),
      (err) => err.code === "E-INPUT-050" && err.mention_count === 1 && err.linked_count === 1,
    );

    testDb.exec("DELETE FROM evidence_identifiers; DELETE FROM evidence");
    assert.equal(manuscriptsModel.removeManuscript(made.id), true);
    assert.equal(manuscriptsModel.getManuscriptById(made.id), undefined);
  });

  test("a failed link write leaves the old entry untouched", () => {
    const made = seed({
      technical_name: "A1",
      links: [{ label: "Webpage", url: "https://example.com/a1" }],
    });
    assert.throws(() =>
      manuscriptsModel.updateManuscript(made.id, {
        technical_name: "A2",
        links: [
          { label: "One", url: "https://example.com/same" },
          { label: "Two", url: "https://example.com/same" },
        ],
      }),
    );
    const after = manuscriptsModel.getManuscriptById(made.id);
    assert.equal(after.technical_name, "A1");
    assert.deepStrictEqual(after.links, [{ label: "Webpage", url: "https://example.com/a1" }]);
  });
});

describe("manuscripts model: witnesses cite", () => {
  beforeEach(clearAll);

  test("a published witness raises the cited count and a draft does not", () => {
    const manuscript = seed({ common_name: "Cited", technical_name: "C1", published: true });
    const insert = testDb.prepare(
      "INSERT INTO witnesses (witness_type, witness_code, slug, title, published_draft) VALUES ('external', ?, ?, ?, ?)",
    );
    const link = testDb.prepare("INSERT INTO witness_identifiers (witness_id, identifier_id) VALUES (?, ?)");
    const cited = () => manuscriptsModel.getPublishedManuscripts({ minCitations: 1 }).items.length;
    link.run(insert.run("EW-001", "d", "D", 0).lastInsertRowid, manuscript.id);
    assert.equal(cited(), 0);
    link.run(insert.run("EW-002", "p", "P", 1).lastInsertRowid, manuscript.id);
    assert.equal(cited(), 1);
  });
});

describe("manuscripts model: world events as citing records", () => {
  beforeEach(clearAll);

  test("a published event raises the public count and a draft does not", () => {
    const cited = seed({ common_name: "Cited", technical_name: "C1", published: true });
    testDb.exec("DELETE FROM world_events");
    const insert = testDb.prepare(
      "INSERT INTO world_events (code, slug, title, published_draft) VALUES (?, ?, ?, ?)",
    );
    const link = testDb.prepare(
      "INSERT INTO world_event_identifiers (world_event_id, identifier_id) VALUES (?, ?)",
    );
    const cite = (code, slug, published) => link.run(insert.run(code, slug, slug, published).lastInsertRowid, cited.id);
    const count = (minCitations) => manuscriptsModel.getPublishedManuscripts({ minCitations }).total;

    cite("WE-901", "draft", 0);
    assert.equal(count(1), 0);
    cite("WE-902", "shown", 1);
    assert.equal(count(1), 1);
    assert.equal(count(2), 0);
  });
});
