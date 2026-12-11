// Guide test for setup/ARCHITECTURE/news-and-blog-records.md ("Cross-module behaviour", rows 1 to 4).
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
const newsRoute = read("api/routes/news-articles.js");
const safeUrl = read("frontend/assets/js/utils/safe-url.js");
const modelHelpers = read("api/models/model-helpers.js");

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

// ── Row 3 ────────────────────────────────────────────────────────────────────

/** Scheme names in `new Set([...])` for a named constant, or "" when absent. */
function schemesOf(text, constName) {
  const list = text.match(new RegExp(`${constName} = new Set\\(\\[([^\\]]*)\\]\\)`))?.[1] ?? "";
  return list.replace(/["'\s]/g, "");
}

/** True when the handler span from `router.<verb>(` to the next route names the check. */
function handlerChecksUrl(routeText, verb) {
  const start = routeText.indexOf(`router.${verb}(`);
  if (start === -1) return false;
  const next = routeText.indexOf("\nrouter.", start + 1);
  const span = routeText.slice(start, next === -1 ? undefined : next);
  return span.includes("isAllowedNewsUrl(req.body.news_article_url)");
}

/** True when isAllowedNewsUrl refuses a trimmed bare host (a dot in the first segment, no scheme). */
function refusesBareHost(routeText) {
  const body = routeText.match(/function isAllowedNewsUrl\([\s\S]*?\n}\n/)?.[0] ?? "";
  return body.includes("/^(?![/#?]|\\.{1,2}\\/)[^/?#]*\\./.test(trimmed)");
}

/** Row 3: the write routes check the URL, with the scheme list that the render side uses. */
function urlGateHolds(routeText, safeUrlText) {
  const writeScheme = schemesOf(routeText, "ALLOWED_URL_PROTOCOLS");
  const renderScheme = schemesOf(safeUrlText, "ALLOWED_PROTOCOLS");
  return (
    writeScheme !== "" &&
    writeScheme === renderScheme &&
    handlerChecksUrl(routeText, "post") &&
    handlerChecksUrl(routeText, "put") &&
    refusesBareHost(routeText)
  );
}

describe(`${GUIDE} row 3: news URL scheme`, () => {
  test("the write routes check news_article_url against the render scheme list", () => {
    assert.ok(urlGateHolds(newsRoute, safeUrl), `The URL gate or its scheme list differs. Rule: ${GUIDE}, row 3.`);
  });

  test("a missing PUT check is rejected", () => {
    const putAt = newsRoute.indexOf("router.put(");
    const withoutPut = newsRoute.slice(0, putAt) + newsRoute.slice(putAt).replace("isAllowedNewsUrl(", "skip(");
    assert.notEqual(withoutPut, newsRoute);
    assert.ok(!urlGateHolds(withoutPut, safeUrl));
  });

  test("a missing bare-host refusal is rejected", () => {
    const withoutBareHost = newsRoute.replace("/^(?![/#?]|\\.{1,2}\\/)[^/?#]*\\./.test(trimmed)", "false");
    assert.notEqual(withoutBareHost, newsRoute);
    assert.ok(!urlGateHolds(withoutBareHost, safeUrl), `The bare-host refusal is missing. Rule: ${GUIDE}, row 3.`);
  });

  test("a scheme list that differs from the render side is rejected", () => {
    assert.ok(!urlGateHolds(newsRoute.replace("new Set(['http:', 'https:'])", "new Set(['http:'])"), safeUrl));
  });
});

// ── Row 4 ────────────────────────────────────────────────────────────────────

/** The statement that getAllPublished returns when it gets no page and no limit. */
function bareStatement(modelText) {
  const body = modelText.match(/function getAllPublished\([\s\S]*?\n}\n/)?.[0] ?? "";
  return body.match(/if \(page === undefined && limit === undefined\) \{\s*return ([^;]*);/)?.[1] ?? "";
}

/** Row 4: the bare list and the paginate clamp both read the one shared cap. */
function capIsShared(modelText, helpersText) {
  const bare = bareStatement(modelText);
  return (
    modelText.includes("  MAX_PAGE_LIMIT,") &&
    bare.includes("LIMIT ?") &&
    bare.endsWith(".all(MAX_PAGE_LIMIT)") &&
    helpersText.includes("module.exports = {\n  MAX_PAGE_LIMIT,") &&
    helpersText.includes("1), MAX_PAGE_LIMIT);")
  );
}

describe(`${GUIDE} row 4: shared bare-list cap`, () => {
  test("the bare list and the paginate clamp use MAX_PAGE_LIMIT", () => {
    assert.ok(capIsShared(model, modelHelpers), `The cap is not shared. Rule: ${GUIDE}, row 4.`);
  });

  test("a literal cap in the bare list is rejected", () => {
    const literal = model.replace(".all(MAX_PAGE_LIMIT)", ".all(500)");
    assert.notEqual(literal, model);
    assert.ok(!capIsShared(literal, modelHelpers));
  });

  test("the shared cap in another statement does not count", () => {
    const elsewhere = model.replace(".all(MAX_PAGE_LIMIT)", ".all(500)") + "other.all(MAX_PAGE_LIMIT);\n";
    assert.ok(!capIsShared(elsewhere, modelHelpers));
  });

  test("a literal clamp in paginate is rejected", () => {
    assert.ok(!capIsShared(model, modelHelpers.replace("1), MAX_PAGE_LIMIT);", "1), 500);")));
  });
});
