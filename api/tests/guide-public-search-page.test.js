// Guide test for setup/ARCHITECTURE/public-search-page.md ("Cross-module behaviour", rows 1 to 4).
//
// This file does not test behaviour. It reads source files as text and fails
// when code breaks a rule that the guide states. The "each scan can fail" block
// feeds each check a broken copy.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const {
  read, loadersOf, idsLookedUp, missingIds, pageIdBreaks, linkPrefixes, urlPatterns, strayLinks,
} = require("./helpers/page-contract");

const GUIDE = "setup/ARCHITECTURE/public-search-page.md";
const SCRIPTS = ["search.js"];
const source = (script) => read(`frontend/assets/js/${script}`);

describe(`${GUIDE} row 1: page ids`, () => {
  test("each page that loads a script has the ids it looks up", () => {
    assert.deepEqual(pageIdBreaks(SCRIPTS), [], `Rule: ${GUIDE}, row 1.`);
  });

  test("a page without one id is rejected", () => {
    const [script] = SCRIPTS;
    const [page] = loadersOf(script);
    const [id] = idsLookedUp(source(script));
    const altered = read(page).replace(`id="${id}"`, 'id="other"');
    assert.deepEqual(missingIds(source(script), altered), [id]);
  });
});

const LINKING = ["search.js"];

describe(`${GUIDE} row 2: detail links`, () => {
  test("each detail link uses the address prefix of a content type", () => {
    for (const script of LINKING) {
      assert.ok(linkPrefixes(source(script)).length > 0, `${script}: the scan found no link. Rule: ${GUIDE}, row 2.`);
      assert.deepEqual(strayLinks(source(script), urlPatterns()), [], `${script}: a link leads to no page. Rule: ${GUIDE}, row 2.`);
    }
  });

  test("a link to an unknown prefix is rejected", () => {
    assert.deepEqual(strayLinks("`/nowhere/${encodeURIComponent(slug)}`", urlPatterns()), ["/nowhere/"]);
  });
});

const MODEL = "api/models/search.model.js";
const sorted = (list) => [...list].sort();
const modelTypes = (text) => {
  const body = text.match(/const SEARCHABLE = \{([\s\S]*?)\n\};/)?.[1] ?? "";
  return sorted([...body.matchAll(/^  "?([\w-]+)"?: \{/gm)].map((m) => m[1]));
};
const chipTypes = (html) =>
  sorted([...html.matchAll(/data-type="([\w-]+)"/g)].map((m) => m[1]).filter((type) => type !== "all"));
const linkedTypes = (script) => sorted([...script.matchAll(/case "([\w-]+)":/g)].map((m) => m[1]));

describe(`${GUIDE} row 3: result types`, () => {
  const page = () => read(loadersOf("search.js")[0]);

  test("the chips and the result links cover each type that the model searches", () => {
    const types = modelTypes(read(MODEL));
    assert.ok(types.length > 0, `No type found in ${MODEL}. Rule: ${GUIDE}, row 3.`);
    assert.deepEqual(chipTypes(page()), types, `The search page chips differ from ${MODEL}. Rule: ${GUIDE}, row 3.`);
    assert.deepEqual(linkedTypes(source("search.js")), types, `search.js links differ from ${MODEL}. Rule: ${GUIDE}, row 3.`);
  });

  test("a missing chip or link is rejected", () => {
    const types = modelTypes(read(MODEL));
    assert.notDeepEqual(chipTypes(page().replace('data-type="news"', "")), types);
    assert.notDeepEqual(linkedTypes(source("search.js").replace('case "news":', "")), types);
  });
});

/** Row 4: each toggle names, in aria-controls, an element that the page has. */
function filterToggleHolds(html) {
  const toggle = html.match(/<[^>]*data-action="filter-toggle"[^>]*>/)?.[0] ?? "";
  const target = toggle.match(/aria-controls="([\w-]+)"/)?.[1];
  return Boolean(target) && html.includes(`id="${target}"`);
}

describe(`${GUIDE} row 4: filter panel`, () => {
  const pages = () => loadersOf("evidence-list.js");

  test("the page of each caller has a toggle and its panel", () => {
    assert.ok(pages().length > 0 && source("evidence-list.js").includes("initFilterPanel()"), `Rule: ${GUIDE}, row 4.`);
    for (const page of pages()) {
      assert.ok(filterToggleHolds(read(page)), `${page} has no filter toggle with a panel. Rule: ${GUIDE}, row 4.`);
    }
  });

  test("a toggle that names no panel is rejected", () => {
    const altered = read(pages()[0]).replace('aria-controls="filter-chips"', 'aria-controls="gone"');
    assert.ok(!filterToggleHolds(altered));
  });
});
