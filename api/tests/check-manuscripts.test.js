// Tests for scripts/check-manuscripts.js — invented fixture database only.
// Each report class is found once, --check fails on each failure class and
// passes clean, warnings do not fail it, and neither mode writes.

process.env.DB_PATH = ":memory:";

const { test, describe, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const { createTestDb } = require("./helpers/db");
const { auditManuscripts, checkReport, run } = require("../scripts/check-manuscripts");

let db;

function manuscript({ technical, common, published = 1, dated = true, located = true, key } = {}) {
  const id = db
    .prepare(
      `INSERT INTO identifiers
         (manuscript_number, manuscript_title, manuscript_location,
          manuscript_date_display, manuscript_date_start_year,
          manuscript_number_key, published_draft)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      technical ?? null,
      common ?? null,
      located ? "(Library, City, Country)" : null,
      dated ? "c. 100 AD" : null,
      dated ? 100 : null,
      key === undefined ? (technical ? technical.toLowerCase() : null) : key,
      published,
    ).lastInsertRowid;
  return id;
}

function addLink(id, url = `https://example.com/${id}`) {
  db.prepare("INSERT INTO identifier_links (identifier_id, label, url) VALUES (?, 'Webpage', ?)").run(id, url);
}

function identifierNode(identifierId) {
  return { type: "identifier", identifierId };
}

function documentWith(content) {
  return JSON.stringify({ version: 1, blocks: [{ type: "paragraph", content }] });
}

function insertEvidence(slug, description) {
  return db
    .prepare("INSERT INTO evidence (title, slug, description) VALUES ('E', ?, ?)")
    .run(slug, description).lastInsertRowid;
}

function snapshot() {
  return JSON.stringify({
    identifiers: db.prepare("SELECT * FROM identifiers ORDER BY id").all(),
    resources: db.prepare("SELECT * FROM resources ORDER BY id").all(),
    evidence: db.prepare("SELECT * FROM evidence ORDER BY id").all(),
    links: db.prepare("SELECT * FROM identifier_links ORDER BY id").all(),
  });
}

beforeEach(() => {
  db = createTestDb();
});

describe("check-manuscripts audit", () => {
  test("each report class is found once", () => {
    const cited = manuscript({ technical: "C1", common: "Cited" });
    addLink(cited);
    const draft = manuscript({ technical: "D1", published: 0, dated: false, located: false });
    const duplicateA = manuscript({ technical: "Dup 1" });
    const duplicateB = manuscript({ technical: "dup  1", key: "dup  1" });
    addLink(duplicateA);
    addLink(duplicateB);
    db.prepare("UPDATE identifiers SET external_url = 'ftp://example.com/old' WHERE id = ?").run(draft);

    const evidenceId = db
      .prepare("INSERT INTO evidence (title, slug, description, published_draft) VALUES ('E', 'e', ?, 1)")
      .run(`Cited [id:${cited}], missing [id:999999], unlinked [id:${draft}].`)
      .lastInsertRowid;
    db.prepare("INSERT INTO evidence_identifiers (evidence_id, identifier_id) VALUES (?, ?)").run(evidenceId, cited);

    db.prepare(
      "INSERT INTO resources (list_key, resource_title, published_draft, item_type) VALUES ('manuscripts', 'Manual', 1, 'item')",
    ).run();
    db.prepare(
      "INSERT INTO resources (list_key, resource_title, published_draft, item_type, in_holding_pen) VALUES ('manuscripts', 'Heading', 0, 'subheading', 1)",
    ).run();

    const report = auditManuscripts(db);
    assert.deepStrictEqual(report.manuscripts, {
      total: 4, published: 3, draft: 1, mentioned: 2, neverMentioned: 2,
    });
    assert.equal(report.manualRows.total, 2);
    assert.equal(report.manualRows.published, 1);
    assert.equal(report.manualRows.subheadings, 1);
    assert.equal(report.manualRows.holdingPen, 1);
    assert.deepStrictEqual(report.citations.unresolved, [
      { source: "evidence", item_id: evidenceId, identifier_id: 999999, occurrences: 1 },
    ]);
    assert.deepStrictEqual(report.citations.unlinked, [
      { source: "evidence", item_id: evidenceId, identifier_id: draft, occurrences: 1 },
    ]);
    assert.deepStrictEqual(report.duplicates, [
      { key: "dup 1", ids: [duplicateA, duplicateB] },
    ]);
    assert.deepStrictEqual(report.missing.date, [draft]);
    assert.deepStrictEqual(report.missing.location, [draft]);
    assert.deepStrictEqual(report.missing.webpage, [draft]);
    assert.deepStrictEqual(report.skippedExternalUrls, [
      { id: draft, external_url: "ftp://example.com/old" },
    ]);
    assert.deepStrictEqual(report.keyMismatches, [duplicateB]);
  });

  test("an identifier node counts its manuscript as mentioned", () => {
    const id = manuscript({ technical: "N1" });
    const body = { version: 1, blocks: [{ type: "paragraph", content: [{ type: "identifier", identifierId: id }] }] };
    db.prepare("INSERT INTO evidence (title, slug, description) VALUES ('E', 'n', ?)").run(JSON.stringify(body));

    assert.equal(auditManuscripts(db).manuscripts.mentioned, 1);
  });

  test("an unresolved identifier node is reported", () => {
    const body = documentWith([identifierNode(999998)]);
    const evidenceId = insertEvidence("nodeMissing", body);

    const { citations } = auditManuscripts(db);
    assert.deepStrictEqual(citations.unresolved, [
      { source: "evidence", item_id: evidenceId, identifier_id: 999998, occurrences: 1 },
    ]);
    assert.deepStrictEqual(citations.unlinked, []);
    assert.equal(run(["--check"], db, () => {}), 1);
  });

  test("a challenge summary citation is linted against the challenge junction", () => {
    db.prepare("INSERT INTO challenges (slug, academic_popular, challenge_title, challenge_summary) VALUES (?, 'popular', ?, ?)")
      .run("summary-cite", "Summary cite", documentWith([identifierNode(999997)]));

    const { citations } = auditManuscripts(db);
    db.prepare("DELETE FROM challenges WHERE slug = ?").run("summary-cite");
    assert.deepStrictEqual(
      citations.unresolved.map((c) => [c.source, c.identifier_id]),
      [["challenges", 999997]],
    );
  });

  test("an unlinked identifier node is reported", () => {
    const id = manuscript({ technical: "NodeU 1" });
    addLink(id);
    const evidenceId = insertEvidence("nodeUnlinked", documentWith([identifierNode(id)]));

    const { citations } = auditManuscripts(db);
    assert.deepStrictEqual(citations.unresolved, []);
    assert.deepStrictEqual(citations.unlinked, [
      { source: "evidence", item_id: evidenceId, identifier_id: id, occurrences: 1 },
    ]);
    assert.equal(run(["--check"], db, () => {}), 1);
  });

  test("a linked identifier node passes", () => {
    const id = manuscript({ technical: "NodeL 1" });
    addLink(id);
    const evidenceId = insertEvidence("nodeLinked", documentWith([identifierNode(id)]));
    db.prepare("INSERT INTO evidence_identifiers (evidence_id, identifier_id) VALUES (?, ?)").run(evidenceId, id);

    const { citations } = auditManuscripts(db);
    assert.deepStrictEqual(citations.unresolved, []);
    assert.deepStrictEqual(citations.unlinked, []);
    assert.equal(run(["--check"], db, () => {}), 0);
  });

  test("a token and a node for one unlinked pair count as one entry", () => {
    const id = manuscript({ technical: "Pair 1" });
    addLink(id);
    const body = documentWith([identifierNode(id), { type: "text", text: ` [id:${id}]` }]);
    const evidenceId = insertEvidence("pair", body);

    const { citations } = auditManuscripts(db);
    assert.deepStrictEqual(citations.unlinked, [
      { source: "evidence", item_id: evidenceId, identifier_id: id, occurrences: 2 },
    ]);
  });

  test("an MLA node and a body that is not a document are ignored", () => {
    const mla = documentWith([{ type: "mla", sourceId: 424243 }]);
    insertEvidence("mlaOnly", mla);
    insertEvidence("notDocument", `{"identifierId": 424244, "blocks": "broken"}`);

    const { citations } = auditManuscripts(db);
    assert.deepStrictEqual(citations.unresolved, []);
    assert.deepStrictEqual(citations.unlinked, []);
  });

  test("audit and check leave every row unchanged", () => {
    const id = manuscript({ technical: "K1" });
    addLink(id);
    const before = snapshot();
    const lines = [];
    assert.equal(run(["--audit"], db, (line) => lines.push(line)), 0);
    assert.equal(run(["--check"], db, (line) => lines.push(line)), 0);
    assert.equal(snapshot(), before);
    assert.match(lines.join("\n"), /Manuscripts: 1/);
  });

  test("a usage error returns 2", () => {
    assert.equal(run([], db, () => {}), 2);
    assert.equal(run(["--convert-manual-rows"], db, () => {}), 2);
  });
});

describe("check-manuscripts linter", () => {
  test("a clean fixture passes", () => {
    const id = manuscript({ technical: "Clean 1" });
    addLink(id);
    const { failures, warnings } = checkReport(auditManuscripts(db));
    assert.deepStrictEqual(failures, []);
    assert.deepStrictEqual(warnings, []);
    assert.equal(run(["--check"], db, () => {}), 0);
  });

  test("warnings do not fail the check", () => {
    manuscript({ technical: "Warn 1", dated: false, located: false });
    const { failures, warnings } = checkReport(auditManuscripts(db));
    assert.deepStrictEqual(failures, []);
    assert.equal(warnings.length, 3);
    assert.equal(run(["--check"], db, () => {}), 0);
  });

  test("each failure class fails the check", () => {
    const cases = {
      unresolved: () => {
        db.prepare(
          "INSERT INTO evidence (title, slug, description, published_draft) VALUES ('E', 'u', '[id:424242]', 1)",
        ).run();
      },
      unlinked: () => {
        const id = manuscript({ technical: "U1" });
        addLink(id);
        db.prepare(
          "INSERT INTO evidence (title, slug, description, published_draft) VALUES ('E', 'u2', ?, 1)",
        ).run(`[id:${id}]`);
      },
      duplicate: () => {
        addLink(manuscript({ technical: "Same 1" }));
        addLink(manuscript({ technical: "same 1", key: "same 1 " }));
      },
      publishedManualRow: () => {
        db.prepare(
          "INSERT INTO resources (list_key, resource_title, published_draft) VALUES ('manuscripts', 'Manual', 1)",
        ).run();
      },
    };
    for (const [name, seedCase] of Object.entries(cases)) {
      db = createTestDb();
      seedCase();
      const { failures } = checkReport(auditManuscripts(db));
      assert.equal(failures.length, 1, name);
      assert.equal(run(["--check"], db, () => {}), 1, name);
    }
  });

  test("a draft manual row and a parked row do not fail the check", () => {
    db.prepare(
      "INSERT INTO resources (list_key, resource_title, published_draft, in_holding_pen) VALUES ('manuscripts', 'Parked', 0, 1)",
    ).run();
    assert.equal(run(["--check"], db, () => {}), 0);
  });
});
