// Guide test for setup/ARCHITECTURE/sources.md ("Cross-module behaviour", rows 1 to 4 and 6).
//
// This file does not test behaviour. It reads source files as text and fails
// when code breaks a rule that the guide states. Each check is a pure function
// of the file texts, so the "each scan can fail" block can feed it a broken copy.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

const REPO = path.resolve(__dirname, "..", "..");
const GUIDE = "setup/ARCHITECTURE/sources.md";
const MODEL = "api/models/mla-source.model.js";
const JUNCTIONS = "api/models/relations/junctions.js";
const PANEL = "admin/assets/js/admin-mla-sources.js";
const EDITOR = "admin/assets/js/admin-rich-text-editor.js";
const RENDERER = "frontend/assets/js/utils/content-markers.js";
const DOCUMENT_RENDERER = "frontend/assets/js/utils/rich-text.js";
const ROUTE = "api/routes/sources.js";
const SCHEMA = "database/schema.sql";

function read(relPath) {
  return fs.readFileSync(path.join(REPO, relPath), "utf8");
}

/** The sorted column names of one quoted list constant, without a table prefix. */
function columns(text, constant) {
  const match = text.match(new RegExp(`const ${constant} = "([^"]+)"|const ${constant} = '([^']+)'`));
  const list = match?.[1] ?? match?.[2];
  return list ? list.split(",").map((c) => c.trim().replace(/^m\./, "")).sort() : [];
}

function rowOneHolds(modelText, junctionText) {
  const listed = columns(modelText, "ALL_COLUMNS");
  return listed.length > 0 && listed.join() === columns(junctionText, "MLA_COLUMNS").join();
}

/**
 * Row 2: the panel inserts an atomic `mla` node through the editor, the node
 * holds the source id in `sourceId`, the document renderer resolves that id,
 * and a legacy markdown marker resolves the same way. No hand-typed marker
 * hint is shown.
 */
function rowTwoHolds(panelText, editorText, rendererText, documentRendererText) {
  return (
    panelText.includes("editor.insertMla(id)") &&
    !panelText.includes('"Marker: [mla:"') &&
    editorText.includes("schema.nodes.mla.create({ sourceId: sourceId })") &&
    documentRendererText.includes("const id = node.sourceId ?? node.id;") &&
    documentRendererText.includes("context.mlaMap.get(id)") &&
    /\\\[\(mla\|id\|fn\):\(\\d\+\)\\\]/.test(rendererText) &&
    rendererText.includes("mlaMap.set(src.id, src)")
  );
}

const rowTwo = () => rowTwoHolds(read(PANEL), read(EDITOR), read(RENDERER), read(DOCUMENT_RENDERER));

/** Admin pages that mount the panel, directly or through the shared editor helper. */
function mountingPages(dir = "admin") {
  return fs.readdirSync(path.join(REPO, dir), { withFileTypes: true }).flatMap((entry) => {
    const rel = `${dir}/${entry.name}`;
    if (entry.isDirectory()) return mountingPages(rel);
    return rel.endsWith(".html") && /AdminMlaSources\.mount|mountMlaPanel/.test(read(rel)) ? [rel] : [];
  });
}

function rowThreeHolds(pageText) {
  return pageText.includes("getSelectedIds()") && pageText.includes("mla_source_ids");
}

/** The panel's blank-save message, and the route checks POST and PUT with the model's rule. */
function rowFourHolds(panelText, routeText, modelText) {
  const routeChecks = routeText.split("hasCitationContent(").length - 1;
  return (
    panelText.includes('"Enter at least one field before saving."') &&
    routeChecks >= 2 &&
    modelText.includes("function hasCitationContent(")
  );
}

/** Row 4: the panel's field keys are the model's citation columns. */
function panelCoversColumns(panelText, modelText) {
  const keys = [...panelText.matchAll(/key: "(mla_\w+)"/g)].map((m) => m[1]).sort();
  const writable = modelText.match(/const WRITABLE_COLUMNS = \[([\s\S]*?)\];/)?.[1] ?? "";
  const content = [...writable.matchAll(/'(mla_\w+)'/g)].map((m) => m[1]).sort();
  return content.length > 0 && keys.join() === content.join();
}

/** Row 6: the model takes no state, and counts each table of the schema that links a source. */
function rowSixHolds(modelText, schemaText) {
  const tables = [...schemaText.matchAll(/CREATE TABLE (?:IF NOT EXISTS )?(\w+_mla_sources)\b/g)].map((m) => m[1]).sort();
  const counted = [...(modelText.match(/const CITATION_TABLES = \[([\s\S]*?)\];/)?.[1] ?? "").matchAll(/'(\w+)'/g)].map((m) => m[1]).sort();
  const writable = modelText.match(/const WRITABLE_COLUMNS = \[([\s\S]*?)\];/)?.[1] ?? "";
  return tables.length > 0 && tables.join() === counted.join() && !writable.includes("published_draft");
}

describe(`${GUIDE} cross-module behaviour`, () => {
  test(`row 6: ${MODEL} counts every citation table and takes no state`, () => {
    assert.ok(rowSixHolds(read(MODEL), read(SCHEMA)), `CITATION_TABLES in ${MODEL} misses a table of ${SCHEMA}, or the model writes published_draft. Rule: ${GUIDE}, row 6.`);
  });

  test(`row 4: ${PANEL} has a field for each citation column of ${MODEL}`, () => {
    assert.ok(panelCoversColumns(read(PANEL), read(MODEL)), `FIELD_GROUPS in ${PANEL} differs from WRITABLE_COLUMNS in ${MODEL}. Rule: ${GUIDE}, row 4.`);
  });

  test(`row 1: ${JUNCTIONS} and ${MODEL} list the same source columns`, () => {
    assert.ok(rowOneHolds(read(MODEL), read(JUNCTIONS)), `MLA_COLUMNS in ${JUNCTIONS} differs from ALL_COLUMNS in ${MODEL}. Rule: ${GUIDE}, row 1.`);
  });

  test(`row 2: ${PANEL} inserts an atomic mla node holding sourceId, resolved by ${DOCUMENT_RENDERER} and the legacy marker in ${RENDERER}`, () => {
    assert.ok(rowTwo(), `The atomic mla sourceId contract differs between ${PANEL}, ${EDITOR}, ${DOCUMENT_RENDERER} and ${RENDERER}. Rule: ${GUIDE}, row 2.`);
  });

  test("row 3: each page that mounts the panel sends mla_source_ids", () => {
    const pages = mountingPages();
    assert.ok(pages.length > 0, `No admin page mounts the panel. Rule: ${GUIDE}, row 3.`);
    assert.deepEqual(pages.filter((p) => !rowThreeHolds(read(p))), [], `A page mounts the panel and does not send mla_source_ids. Rule: ${GUIDE}, row 3.`);
  });

  test(`row 4: ${PANEL}, ${ROUTE} and ${MODEL} each refuse a blank save`, () => {
    assert.ok(rowFourHolds(read(PANEL), read(ROUTE), read(MODEL)), `The blank-save check is missing from ${PANEL}, ${ROUTE} or ${MODEL}. Rule: ${GUIDE}, row 4.`);
  });
});

describe(`${GUIDE} each scan can fail`, () => {
  test("row 6: a table that is not counted is rejected", () => {
    assert.ok(!rowSixHolds(read(MODEL).replace("'blog_post_mla_sources',", ""), read(SCHEMA)));
  });

  test("row 1: a column missing from the junction list is rejected", () => {
    const altered = read(JUNCTIONS).replace("m.mla_book_title, ", "");
    assert.ok(!rowOneHolds(read(MODEL), altered));
  });

  test("row 2: a renamed marker in the renderer is rejected", () => {
    const altered = read(RENDERER).replace("(mla|id|fn)", "(src|id|fn)");
    assert.ok(!rowTwoHolds(read(PANEL), read(EDITOR), altered, read(DOCUMENT_RENDERER)));
  });

  test("row 2: a panel that shows a hand-typed marker instead of inserting a node is rejected", () => {
    const altered = read(PANEL).replace("editor.insertMla(id)", '"Marker: [mla:" + id + "]"');
    assert.ok(!rowTwoHolds(altered, read(EDITOR), read(RENDERER), read(DOCUMENT_RENDERER)));
  });

  test("row 2: an editor node without sourceId is rejected", () => {
    const altered = read(EDITOR).replace("schema.nodes.mla.create({ sourceId: sourceId })", "schema.nodes.mla.create({ id: sourceId })");
    assert.ok(!rowTwoHolds(read(PANEL), altered, read(RENDERER), read(DOCUMENT_RENDERER)));
  });

  test("row 2: a document renderer that ignores sourceId is rejected", () => {
    const altered = read(DOCUMENT_RENDERER).replace("node.sourceId ?? node.id", "node.id");
    assert.ok(!rowTwoHolds(read(PANEL), read(EDITOR), read(RENDERER), altered));
  });

  test("row 3: a page that renames the payload key is rejected", () => {
    assert.ok(!rowThreeHolds("x.getSelectedIds(); body = { source_ids: [] };"));
  });

  test("row 4: a panel that lacks a citation column is rejected", () => {
    const altered = read(PANEL).replace('key: "mla_website_url"', 'key: "website_url"');
    assert.ok(!panelCoversColumns(altered, read(MODEL)));
  });

  test("row 4: a route with only one blank check is rejected", () => {
    const altered = read(ROUTE).replace("if (!mlaSourceModel.hasCitationContent({ ...current, ...req.body }))", "if (false)");
    assert.ok(!rowFourHolds(read(PANEL), altered, read(MODEL)));
  });

  test("row 4: a panel without the blank-save message is rejected", () => {
    const altered = read(PANEL).replace("Enter at least one field before saving.", "Saving.");
    assert.ok(!rowFourHolds(altered, read(ROUTE), read(MODEL)));
  });
});
