// Guide test for setup/ARCHITECTURE/news-and-blog-records.md ("Cross-module behaviour", rows 1 and 2).
//
// This file does not test behaviour. It reads source files as text and fails
// when code breaks a rule that the guide states. The "is rejected" tests feed
// each check a broken copy.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const { read } = require("./helpers/page-contract");

const GUIDE = "setup/ARCHITECTURE/news-and-blog-records.md";
const model = read("api/models/blog-post.model.js");
const listScripts = ["blog-list.js", "news-and-blog.js"].map((name) => read(`frontend/assets/js/${name}`));
const detailScript = read("frontend/assets/js/blog-detail.js");

// ── Row 1 ────────────────────────────────────────────────────────────────────

/** Column names of LIST_COLUMNS. A computed column counts by its alias. */
function listColumns(text) {
  const body = text.match(/const LIST_COLUMNS = \[([\s\S]*?)\]\.join/)?.[1] ?? "";
  return [...body.matchAll(/(?:"|AS )(\w+)["`],/g)].map((m) => m[1]);
}

const readByLists = (scripts) => [
  ...new Set(scripts.flatMap((s) => [...s.matchAll(/\bpost\.(\w+)/g)].map((m) => m[1]))),
];

const unsupplied = (modelText, scripts) => {
  const columns = listColumns(modelText);
  return readByLists(scripts).filter((name) => !columns.includes(name));
};

describe(`${GUIDE} row 1: list columns`, () => {
  test("the list read supplies each column the list scripts read", () => {
    assert.ok(readByLists(listScripts).length > 0, "The scan found no post column in the list scripts.");
    assert.deepEqual(unsupplied(model, listScripts), [], `A list script reads a missing column. Rule: ${GUIDE}, row 1.`);
  });

  test("a dropped column is rejected", () => {
    assert.deepEqual(unsupplied(model.replace('  "blog_thumbnail",\n  "hero_image",', '  "hero_image",'), listScripts), ["blog_thumbnail"]);
    assert.deepEqual(unsupplied(model.replace("AS blog_content", "AS excerpt"), listScripts), ["blog_content"]);
  });
});

// ── Row 2 ────────────────────────────────────────────────────────────────────

/** Row 2: the detail assembly names each set that the article script reads. */
function detailSupplies(modelText, scriptText) {
  const assembly = modelText.match(/function assembleDetail\([\s\S]*?\n}\n/)?.[0] ?? "";
  return ["mla_sources", "identifiers"].every(
    (name) => assembly.includes(`    ${name}: `) && scriptText.includes(`post.${name}`),
  );
}

describe(`${GUIDE} row 2: detail sets`, () => {
  test("the detail read supplies the sources and identifiers", () => {
    assert.ok(detailSupplies(model, detailScript), `The detail names differ. Rule: ${GUIDE}, row 2.`);
  });

  test("a renamed set is rejected", () => {
    assert.ok(!detailSupplies(model.replace("    identifiers: ", "    ids: "), detailScript));
  });
});
