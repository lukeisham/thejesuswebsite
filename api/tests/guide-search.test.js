// Guide test for setup/ARCHITECTURE/search.md ("Cross-module behaviour", rows 1 to 5).
//
// This file does not test behaviour. It reads source files as text and fails
// when code breaks a rule that the guide states. Each check is a pure function
// of the file texts, so the "each scan can fail" block can feed it a broken copy.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const { read } = require("./helpers/page-contract");

const GUIDE = "setup/ARCHITECTURE/search.md";
const MODEL = "api/models/search.model.js";
const SCHEMA = "database/schema.sql";
const PAGE = "frontend/assets/js/search.js";
const FIELDS = ["source.id,", "AS slug", "AS title", "AS result_type", "AS snippet", "AS thumbnail", "'<mark>'"];

const indexNames = (modelText) => [...modelText.matchAll(/fts: "(\w+)"/g)].map((m) => m[1]);

/** Row 1: the indexes that lack the virtual table or one of the three triggers. */
function brokenIndexes(names, schemaText) {
  return names.filter(
    (name) =>
      !schemaText.includes(`CREATE VIRTUAL TABLE ${name} `) ||
      !["ai", "ad", "au"].every((suffix) => schemaText.includes(`CREATE TRIGGER ${name}_${suffix} `)),
  );
}

const missingFields = (modelText) => FIELDS.filter((field) => !modelText.includes(field));

/** Row 2: the page puts the snippet on the screen only through renderSnippet. */
const escapesSnippet = (pageText) => pageText.includes("${renderSnippet(snippet)}") && !pageText.includes("raw(snippet)");

const exposedClasses = (guideText) =>
  guideText.split("\n").filter((line) => /\| `class` \|/.test(line)).flatMap((line) => [...line.split("|")[1].matchAll(/`\.([\w-]+)`/g)].map((m) => m[1]));

const undefinedClasses = (classes, cssText) => classes.filter((name) => !new RegExp(`\\.${name}(?![\\w-])`).test(cssText));

const styles = () => {
  const registry = JSON.parse(read("setup/ARCHITECTURE/modules.json"));
  const files = registry.modules.find((m) => m.name === "Search").files.filter((f) => f.endsWith(".css"));
  return files.map(read).join("\n");
};

describe(`${GUIDE} cross-module behaviour`, () => {
  test("row 1: each search index has its table and triggers", () => {
    const names = indexNames(read(MODEL));
    assert.ok(names.length > 0, `${MODEL} names no search index.`);
    assert.deepEqual(brokenIndexes(names, read(SCHEMA)), [], `${SCHEMA} lacks a table or trigger of these indexes. Rule: ${GUIDE}, row 1.`);
  });

  test("row 2: each result has the fields that the readers use", () => {
    assert.deepEqual(missingFields(read(MODEL)), [], `${MODEL} no longer selects these result fields. Rule: ${GUIDE}, row 2.`);
  });

  test("row 2: the search page escapes the snippet", () => {
    assert.ok(escapesSnippet(read(PAGE)), `${PAGE} shows the snippet without renderSnippet. Rule: ${GUIDE}, row 2.`);
  });

  test("row 3: the stylesheets define each exposed class", () => {
    const classes = exposedClasses(read(GUIDE));
    assert.ok(classes.length > 0, `${GUIDE} lists no class.`);
    assert.deepEqual(undefinedClasses(classes, styles()), [], `No Search stylesheet defines these classes. Rule: ${GUIDE}, row 3.`);
  });
});

describe(`${GUIDE} each scan can fail`, () => {
  test("row 1: an index with a missing trigger is reported", () => {
    const schema = read(SCHEMA).replace("CREATE TRIGGER evidence_fts_ad ", "CREATE TRIGGER other ");
    assert.deepEqual(brokenIndexes(indexNames(read(MODEL)), schema), ["evidence_fts"]);
  });

  test("row 2: a dropped result field is reported", () => {
    assert.deepEqual(missingFields(read(MODEL).replace("AS thumbnail", "AS picture").replace("AS thumbnail", "AS picture")), ["AS thumbnail"]);
  });

  test("row 2: a snippet passed to raw() is reported", () => {
    assert.equal(escapesSnippet(read(PAGE).replace("renderSnippet(snippet)", "raw(snippet)")), false);
  });

  test("row 3: a class that no stylesheet defines is reported", () => {
    assert.deepEqual(undefinedClasses(["filter-chip", "filter-chi"], styles()), ["filter-chi"]);
  });
});

// Row 4: each record type has its index and its filter chip.
const RECORD_TYPES = ["witnesses", "apologetics", "world-events"];
const unsearchable = (model, html) =>
  RECORD_TYPES.filter((type) => !new RegExp(`^\\s+"?${type}"?: \\{`, "m").test(model) || !html.includes(`data-type="${type}"`));

describe(`${GUIDE} row 4: the record types`, () => {
  const sources = () => [read(MODEL), read("frontend/evidence/search.html")];
  test("each is indexed and has a filter chip", () => {
    assert.deepEqual(unsearchable(...sources()), [], `Rule: ${GUIDE}, row 4.`);
  });
  test("a missing chip is reported", () => {
    const [model, html] = sources();
    assert.deepEqual(unsearchable(model, html.replace('data-type="world-events"', "")), ["world-events"]);
  });
});

// Row 5: the route, the page and its caller name the same mode value.
const fuzzyValueShared = (route, page, html) =>
  route.includes('req.query.mode === "fuzzy"') && page.includes('let activeMode = "fuzzy"') && html.includes('data-mode="fuzzy"');

describe(`${GUIDE} row 5: the fuzzy value`, () => {
  const sources = () => [read("api/routes/search.js"), read(PAGE), read("frontend/evidence/search.html")];
  test("the route and the search page agree on it", () => {
    assert.ok(fuzzyValueShared(...sources()), `The search page and the route name different mode values. Rule: ${GUIDE}, row 5.`);
  });
  test("a renamed chip value is reported", () => {
    const [route, page, html] = sources();
    assert.equal(fuzzyValueShared(route, page, html.replace('data-mode="fuzzy"', 'data-mode="loose"')), false);
  });
});
