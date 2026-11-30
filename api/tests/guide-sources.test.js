// Guide test for setup/ARCHITECTURE/sources.md ("Cross-module behaviour", rows 1 to 3).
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
const RENDERER = "frontend/assets/js/utils/content-markers.js";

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

function rowTwoHolds(panelText, rendererText) {
  return (
    panelText.includes('"Marker: [mla:" + id + "]"') &&
    /\\\[\(mla\|id\|fn\):\(\\d\+\)\\\]/.test(rendererText) &&
    rendererText.includes("mlaMap.set(src.id, src)")
  );
}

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

describe(`${GUIDE} cross-module behaviour`, () => {
  test(`row 1: ${JUNCTIONS} and ${MODEL} list the same source columns`, () => {
    assert.ok(rowOneHolds(read(MODEL), read(JUNCTIONS)), `MLA_COLUMNS in ${JUNCTIONS} differs from ALL_COLUMNS in ${MODEL}. Rule: ${GUIDE}, row 1.`);
  });

  test(`row 2: ${PANEL} and ${RENDERER} share the [mla:N] marker`, () => {
    assert.ok(rowTwoHolds(read(PANEL), read(RENDERER)), `The [mla:N] marker differs between ${PANEL} and ${RENDERER}. Rule: ${GUIDE}, row 2.`);
  });

  test("row 3: each page that mounts the panel sends mla_source_ids", () => {
    const pages = mountingPages();
    assert.ok(pages.length > 0, `No admin page mounts the panel. Rule: ${GUIDE}, row 3.`);
    assert.deepEqual(pages.filter((p) => !rowThreeHolds(read(p))), [], `A page mounts the panel and does not send mla_source_ids. Rule: ${GUIDE}, row 3.`);
  });
});

describe(`${GUIDE} each scan can fail`, () => {
  test("row 1: a column missing from the junction list is rejected", () => {
    const altered = read(JUNCTIONS).replace("m.mla_book_title, ", "");
    assert.ok(!rowOneHolds(read(MODEL), altered));
  });

  test("row 2: a renamed marker in the renderer is rejected", () => {
    const altered = read(RENDERER).replace("(mla|id|fn)", "(src|id|fn)");
    assert.ok(!rowTwoHolds(read(PANEL), altered));
  });

  test("row 3: a page that renames the payload key is rejected", () => {
    assert.ok(!rowThreeHolds("x.getSelectedIds(); body = { source_ids: [] };"));
  });
});
