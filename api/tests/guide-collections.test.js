// Guide test for setup/ARCHITECTURE/collections.md ("Cross-module behaviour", rows 1 to 9).
//
// This file does not test behaviour. It reads source files as text and fails
// when code breaks a rule that the guide states. Each check is a pure function
// of the file texts, so the "each scan can fail" block can feed it a broken copy.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const { idsLookedUp, missingIds, slugIndex, segmentRead } = require("./helpers/page-contract");
const { CONTENT_PAGES } = require("../config/content-pages");

const REPO = path.resolve(__dirname, "..", "..");
const GUIDE = "setup/ARCHITECTURE/collections.md";
const MODEL = "api/models/collection.model.js";
const PUBLISH = "api/routes/publish.js";
const SCHEMA = "database/schema.sql";
const LISTS = ["api/models/content.model.js"];
const POPUP = "admin/assets/js/admin-collection-evidence.js";
const RANKING = "admin/assets/js/admin-ranking.js";
const ROW_CSS = "admin/assets/css/admin-components/resources-list.css";
const COLUMNS = ["id", "slug", "title", "published_draft", "updated_at"];
const CAP_HELPER = "pagedOrBoundedList";
const PAGE_SCRIPT = "frontend/assets/js/collection-detail.js";
const TEMPLATE = "frontend/collections/[slug].html";
const ADMIN_PAGE = "admin/collections/index.html";

/** Row 9: the page publishes and unpublishes through the route, and only its create sends the state. */
function rowNineHolds(pageText) {
  return (
    pageText.includes("Admin.publishItem('collections'") &&
    pageText.includes("Admin.unpublishItem('collections'") &&
    (pageText.match(/published_draft:/g) ?? []).length === 1 &&
    /api\.post\('\/collections', \{[\s\S]*?published_draft: publish \? 1 : 0/.test(pageText)
  );
}

function read(relPath) {
  return fs.readFileSync(path.join(REPO, relPath), "utf8");
}

function rowOneHolds(modelText, publishText) {
  const writable = modelText.match(/const WRITABLE_COLUMNS = \[([^\]]*)\]/)?.[1] ?? "";
  return writable.includes("'published_draft'") && /\bcollections: collectionModel\b/.test(publishText);
}

/** Row 2: the table has each listed column, and each list names the table. */
function rowTwoHolds(schemaText, listTexts) {
  const body = schemaText.match(/CREATE TABLE collections \(([\s\S]*?)\n\);/)?.[1] ?? "";
  return (
    COLUMNS.every((column) => new RegExp(`^\\s+${column}\\s`, "m").test(body)) &&
    listTexts.every((text) => /table: 'collections'/.test(text))
  );
}

function rowThreeHolds(modelText) {
  const publicRead = modelText.match(/function getBySlug\([\s\S]*?\n}\n/)?.[0] ?? "";
  return /AND e\.published_draft = 1/.test(publicRead);
}

function rowFourHolds(modelText) {
  const publicList = modelText.match(/function getAllPublished\([\s\S]*?\n}\n/)?.[0] ?? "";
  return (
    /LEFT JOIN evidence e ON ce\.evidence_id = e\.id AND e\.published_draft = 1/.test(publicList) &&
    /COUNT\(e\.id\) AS evidence_count/.test(publicList)
  );
}

function rowTenHolds(modelText) {
  return /AND w\.published_draft = 1/.test(modelText) && modelText.includes("witnesses: witnessesOf(collection.id, true)");
}

/** Row 6: the public list imports the shared helper and returns through it, so the bare call is capped. */
function rowSixHolds(modelText) {
  const publicList = modelText.match(/function getAllPublished\([\s\S]*?\n}\n/)?.[0] ?? "";
  return new RegExp(`\\b${CAP_HELPER},`).test(modelText) && new RegExp(`return ${CAP_HELPER}\\(`).test(publicList);
}

/** Row 5: the pop-up, AdminRanking and the stylesheet share the row hooks. */
function rowFiveHolds(popupText, rankingText, cssText) {
  return (
    /row\.dataset\.id = /.test(popupText) &&
    /dataset\.id/.test(rankingText) &&
    ["draggable-row", "drag-handle"].every(
      (name) => popupText.includes(`'${name}'`) && rankingText.includes(`'.${name}'`) && cssText.includes(`.${name} {`),
    )
  );
}

describe(`${GUIDE} cross-module behaviour`, () => {
  test(`row 1: ${PUBLISH} can publish through ${MODEL}`, () => {
    assert.ok(rowOneHolds(read(MODEL), read(PUBLISH)), `${MODEL} must write published_draft, and ${PUBLISH} must map collections to it. Rule: ${GUIDE}, row 1.`);
  });

  test("row 2: the dashboard list finds the table and its columns", () => {
    assert.ok(rowTwoHolds(read(SCHEMA), LISTS.map(read)), `${SCHEMA} or ${LISTS.join(", ")} no longer matches the collections table. Rule: ${GUIDE}, row 2.`);
  });

  test(`row 3: the public read in ${MODEL} filters draft evidence`, () => {
    assert.ok(rowThreeHolds(read(MODEL)), `${MODEL} getBySlug must keep only evidence with published_draft = 1. Rule: ${GUIDE}, row 3.`);
  });

  test(`row 4: the public list in ${MODEL} counts only published evidence`, () => {
    assert.ok(rowFourHolds(read(MODEL)), `${MODEL} getAllPublished must join evidence with published_draft = 1 and count e.id. Rule: ${GUIDE}, row 4.`);
  });

  test(`row 10: the public read in ${MODEL} filters draft witnesses`, () => {
    assert.ok(rowTenHolds(read(MODEL)), `${MODEL} getBySlug must keep only witnesses with published_draft = 1. Rule: ${GUIDE}, row 10.`);
  });

  test(`row 5: the rows of ${POPUP} carry what ${RANKING} reads`, () => {
    assert.ok(rowFiveHolds(read(POPUP), read(RANKING), read(ROW_CSS)), `${POPUP}, ${RANKING} and ${ROW_CSS} must share data-id and the row classes. Rule: ${GUIDE}, row 5.`);
  });

  test(`row 6: the public list in ${MODEL} caps its bare call through ${CAP_HELPER}`, () => {
    assert.ok(rowSixHolds(read(MODEL)), `${MODEL} getAllPublished must return through ${CAP_HELPER}. Rule: ${GUIDE}, row 6.`);
  });
});

describe(`${GUIDE} the public page`, () => {
  test(`row 7: ${TEMPLATE} has each id that ${PAGE_SCRIPT} looks up`, () => {
    assert.ok(idsLookedUp(read(PAGE_SCRIPT)).length > 0, `The scan found no id. Rule: ${GUIDE}, row 7.`);
    assert.deepEqual(missingIds(read(PAGE_SCRIPT), read(TEMPLATE)), [], `${TEMPLATE} lacks ids. Rule: ${GUIDE}, row 7.`);
  });

  test(`row 8: ${PAGE_SCRIPT} reads the slug from the right path segment`, () => {
    assert.equal(segmentRead(read(PAGE_SCRIPT)), slugIndex(CONTENT_PAGES.collections.urlPattern), `${PAGE_SCRIPT} reads the wrong segment. Rule: ${GUIDE}, row 8.`);
  });
});

describe(`${GUIDE} row 9: state changes through the publish route`, () => {
  test(`${ADMIN_PAGE} changes state only through the publish route`, () => {
    assert.ok(rowNineHolds(read(ADMIN_PAGE)), `${ADMIN_PAGE} sends a state on a save. Rule: ${GUIDE}, row 9.`);
  });
});

describe(`${GUIDE} each scan can fail`, () => {
  test("row 9: an edit save that sends the state is rejected", () => {
    const altered = read(ADMIN_PAGE).replace("description: document.getElementById('edit-col-desc')", "published_draft: 1, description: document.getElementById('edit-col-desc')");
    assert.ok(!rowNineHolds(altered));
  });

  test("row 1: a model that cannot write published_draft is rejected", () => {
    const altered = read(MODEL).replace("    'published_draft',\n", "");
    assert.ok(!rowOneHolds(altered, read(PUBLISH)));
  });

  test("row 2: a list that drops the table is rejected", () => {
    const altered = LISTS.map(read).map((text) => text.replace("table: 'collections'", "table: 'other'"));
    assert.ok(!rowTwoHolds(read(SCHEMA), altered));
  });

  test("row 3: a public read without the evidence filter is rejected", () => {
    const altered = read(MODEL).replace("WHERE ce.collection_id = ? AND e.published_draft = 1", "WHERE ce.collection_id = ?");
    assert.ok(!rowThreeHolds(altered));
  });

  test("row 10: a public read without the witness filter is rejected", () => {
    const altered = read(MODEL).replace("witnessesOf(collection.id, true)", "witnessesOf(collection.id, false)");
    assert.ok(!rowTenHolds(altered));
  });

  test("row 4: a list that counts draft links is rejected", () => {
    const altered = read(MODEL).replace("ON ce.evidence_id = e.id AND e.published_draft = 1", "ON ce.evidence_id = e.id");
    assert.ok(!rowFourHolds(altered));
  });

  test("row 5: a pop-up that renames the handle class is rejected", () => {
    const altered = read(POPUP).replace("'drag-handle'", "'handle'");
    assert.ok(!rowFiveHolds(altered, read(RANKING), read(ROW_CSS)));
  });

  test("row 6: a public list that bypasses the shared helper is rejected", () => {
    const altered = read(MODEL).replace("return pagedOrBoundedList(", "return paginate(");
    assert.notEqual(altered, read(MODEL));
    assert.ok(!rowSixHolds(altered));
  });

  test("row 7: a template without one id is rejected", () => {
    const [id] = idsLookedUp(read(PAGE_SCRIPT));
    const altered = read(TEMPLATE).replace(`id="${id}"`, 'id="other"');
    assert.deepEqual(missingIds(read(PAGE_SCRIPT), altered), [id]);
  });

  test("row 8: a script that reads another segment is rejected", () => {
    const altered = read(PAGE_SCRIPT).replace(/getSegment\(\d\)/g, "getSegment(7)");
    assert.notEqual(segmentRead(altered), slugIndex(CONTENT_PAGES.collections.urlPattern));
  });
});
