// Guide test for setup/ARCHITECTURE/collections.md ("Cross-module behaviour",
// rows 1 to 4, 6 to 9, 11 to 13 and 15).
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
const read = (relPath) => fs.readFileSync(path.join(REPO, relPath), "utf8");

const MODEL = "api/models/collection.model.js";
const PUBLISH = "api/routes/publish.js";
const SCHEMA = "database/schema.sql";
const LISTS = "api/models/content.model.js";
const LIST_MODEL = "api/models/resource.model.js";
const EDITOR = "admin/assets/js/admin-collection-editor.js";
const ADMIN_LIST = "admin/assets/js/admin-collection-list.js";
const PAGE_SCRIPT = "frontend/assets/js/collection-detail.js";
const INDEX_SCRIPT = "frontend/assets/js/collections-index.js";
const ITEM_RENDER = "frontend/assets/js/collection-item-render.js";
const DECK = "api/services/slide-deck.js";
const TEMPLATE = "frontend/collections/[slug].html";
const CONTENTS_PAGE = "frontend/collections/index.html";
const SLIDES_CSS = "frontend/assets/css/pages/slides.css";
const COLUMNS = ["id", "slug", "title", "published_draft", "updated_at"];
const SLIDE_WORDS = ["title", "artist", "medium", "label", "verses", "credit"];

const block = (text, start) => text.match(new RegExp(`${start}[\\s\\S]*?\\n[\\]}];?\\n`))?.[0] ?? "";
const quoted = (text) => [...text.matchAll(/['"]([\w-]+)['"]/g)].map((m) => m[1]).sort();
const keys = (text) => [...text.matchAll(/^\s+(\w+): \{/gm)].map((m) => m[1]).sort();

/** Row 4: the types and list keys of the model, the editor and the schema. */
function sharedValues(modelText, editorText, listModelText, schemaText) {
  return {
    modelTypes: keys(block(modelText, "const RECORD_TYPES = \\{")),
    editorTypes: keys(block(editorText, "const RECORD_TYPES = \\{")),
    schemaTypes: quoted(schemaText.match(/record_type\s+TEXT CHECK \(record_type IN \(([^)]*)\)/)?.[1] ?? ""),
    modelLists: quoted(listModelText.match(/const VALID_LIST_KEYS = \[([^\]]*)\]/)?.[1] ?? ""),
    editorLists: quoted(editorText.match(/const LIST_KEYS = \[([^\]]*)\]/)?.[1] ?? ""),
  };
}

const sharedValuesHold = (values) =>
  values.modelTypes.length > 0 &&
  values.modelLists.length > 0 &&
  values.modelTypes.join() === values.editorTypes.join() &&
  values.modelTypes.join() === values.schemaTypes.join() &&
  values.modelLists.join() === values.editorLists.join();

const rowOne = (modelText, publishText) =>
  (modelText.match(/const WRITABLE_COLUMNS = \[([^\]]*)\]/)?.[1] ?? "").includes("'published_draft'") &&
  /\bcollections: collectionModel\b/.test(publishText);

const rowTwo = (schemaText, listText) => {
  const body = schemaText.match(/CREATE TABLE collections \(([\s\S]*?)\n\);/)?.[1] ?? "";
  return COLUMNS.every((column) => new RegExp(`^\\s+${column}\\s`, "m").test(body)) && /table: 'collections'/.test(listText);
};

const rowSix = (modelText) =>
  /return pagedOrBoundedList\(/.test(modelText.match(/function getAllPublished\([\s\S]*?\n}\n/)?.[0] ?? "");

/** Row 9: both admin scripts publish through the route, and no save sends the state. */
const rowNine = (texts) =>
  texts.every(
    (text) =>
      text.includes("Admin.publishItem('collections'") &&
      text.includes("Admin.unpublishItem('collections'") &&
      !/published_draft\s*:/.test(text),
  );

const rowThirteen = (renderText, deckText) =>
  SLIDE_WORDS.every((word) => renderText.includes(`item.${word}`) && new RegExp(`\\.${word}\\b`).test(deckText));

const rowFifteen = (scriptText, cssText) => scriptText.includes("slide slide--text") && cssText.includes(".slide--text");

const values = () => sharedValues(read(MODEL), read(EDITOR), read(LIST_MODEL), read(SCHEMA));

describe(`${GUIDE} cross-module behaviour`, () => {
  test(`row 1: ${PUBLISH} can publish through ${MODEL}`, () => {
    assert.ok(rowOne(read(MODEL), read(PUBLISH)), `${MODEL} must write published_draft, and ${PUBLISH} must map collections to it. Rule: ${GUIDE}, row 1.`);
  });

  test("row 2: the dashboard list finds the table and its columns", () => {
    assert.ok(rowTwo(read(SCHEMA), read(LISTS)), `${SCHEMA} or ${LISTS} no longer matches the collections table. Rule: ${GUIDE}, row 2.`);
  });

  test(`row 4: ${EDITOR} offers the types and lists that ${MODEL} accepts`, () => {
    assert.ok(sharedValuesHold(values()), `${JSON.stringify(values())}. Rule: ${GUIDE}, row 4.`);
  });

  test(`row 6: the public list in ${MODEL} caps its bare call`, () => {
    assert.ok(rowSix(read(MODEL)), `${MODEL} getAllPublished must return through pagedOrBoundedList. Rule: ${GUIDE}, row 6.`);
  });

  test(`row 7: ${TEMPLATE} has each id that ${PAGE_SCRIPT} looks up`, () => {
    assert.ok(idsLookedUp(read(PAGE_SCRIPT)).length > 0, `The scan found no id. Rule: ${GUIDE}, row 7.`);
    assert.deepEqual(missingIds(read(PAGE_SCRIPT), read(TEMPLATE)), [], `${TEMPLATE} lacks ids. Rule: ${GUIDE}, row 7.`);
  });

  test(`row 8: ${PAGE_SCRIPT} reads the slug from the right path segment`, () => {
    assert.equal(segmentRead(read(PAGE_SCRIPT)), slugIndex(CONTENT_PAGES.collections.urlPattern), `${PAGE_SCRIPT} reads the wrong segment. Rule: ${GUIDE}, row 8.`);
  });

  test("row 9: state changes through the publish route", () => {
    assert.ok(rowNine([read(EDITOR), read(ADMIN_LIST)]), `${EDITOR} and ${ADMIN_LIST} must use the publish calls and send no state. Rule: ${GUIDE}, row 9.`);
  });

  test(`row 11: ${CONTENTS_PAGE} has no card of its own`, () => {
    assert.ok(!/href="\/collections\/[^"]/.test(read(CONTENTS_PAGE)), `${CONTENTS_PAGE} links a collection by hand. Rule: ${GUIDE}, row 11.`);
  });

  test("row 12: the page fills the count and the card drops it", () => {
    assert.ok(read(PAGE_SCRIPT).includes('"{count}"') && read(INDEX_SCRIPT).includes("{count}"), `${PAGE_SCRIPT} and ${INDEX_SCRIPT} must handle {count}. Rule: ${GUIDE}, row 12.`);
  });

  test(`row 13: ${ITEM_RENDER} and ${DECK} show the same slide words`, () => {
    assert.ok(rowThirteen(read(ITEM_RENDER), read(DECK)), `A slide word is missing from one side. Rule: ${GUIDE}, row 13.`);
  });

  test("row 15: a slide without a picture has its style", () => {
    assert.ok(rowFifteen(read(PAGE_SCRIPT), read(SLIDES_CSS)), `${PAGE_SCRIPT} and ${SLIDES_CSS} must share slide--text. Rule: ${GUIDE}, row 15.`);
  });
});

describe(`${GUIDE} each scan can fail`, () => {
  test("a broken copy of each file is rejected", () => {
    assert.ok(!rowOne(read(MODEL).replace("'published_draft'", "'other'"), read(PUBLISH)));
    assert.ok(!rowTwo(read(SCHEMA), read(LISTS).replace("table: 'collections'", "table: 'other'")));
    assert.ok(!sharedValuesHold(sharedValues(read(MODEL), read(EDITOR).replace("'parables'", "'other'"), read(LIST_MODEL), read(SCHEMA))));
    assert.ok(!rowSix(read(MODEL).replace("return pagedOrBoundedList(", "return paginate(")));
    assert.ok(!rowNine([read(EDITOR).replaceAll("Admin.publishItem('collections'", "other(")]));
    assert.ok(!rowThirteen(read(ITEM_RENDER).replaceAll("item.medium", "item.other"), read(DECK)));
    assert.ok(!rowFifteen(read(PAGE_SCRIPT), ""));
  });

  test("a template without one id and a wrong segment are rejected", () => {
    const [id] = idsLookedUp(read(PAGE_SCRIPT));
    assert.deepEqual(missingIds(read(PAGE_SCRIPT), read(TEMPLATE).replace(`id="${id}"`, 'id="other"')), [id]);
    const altered = read(PAGE_SCRIPT).replace(/getSegment\(\d\)/g, "getSegment(7)");
    assert.notEqual(segmentRead(altered), slugIndex(CONTENT_PAGES.collections.urlPattern));
  });
});
