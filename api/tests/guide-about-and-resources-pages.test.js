// Guide test for setup/ARCHITECTURE/about-and-resources-pages.md ("Cross-module behaviour", rows 1 to 3).
//
// This file does not test behaviour. It reads source files as text and fails
// when code breaks a rule that the guide states. The "each scan can fail" tests
// feed each check a broken copy.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const { read, loadersOf, idsLookedUp, missingIds, pageIdBreaks } = require("./helpers/page-contract");

const GUIDE = "setup/ARCHITECTURE/about-and-resources-pages.md";
const SCRIPT = "resources.js";
const PAGE_DIR = "frontend/resources";
const script = read(`frontend/assets/js/${SCRIPT}`);
const model = read("api/models/resource.model.js");
const schema = read("database/schema.sql");

const quoted = (text) => [...text.matchAll(/["']([a-z]+(?:-[a-z]+)*)["']/g)].map((m) => m[1]).sort();
const listKeys = (text) => quoted(text.match(/const VALID_LIST_KEYS = \[([\s\S]*?)\];/)?.[1] ?? "");
const checkKeys = (text) => quoted(text.match(/list_key\s+TEXT NOT NULL CHECK \(list_key IN \(([\s\S]*?)\)\)/)?.[1] ?? "");
const labelKeys = (text) => {
  const body = text.match(/const LIST_KEY_LABELS = \{([\s\S]*?)\n\};/)?.[1] ?? "";
  return [...body.matchAll(/^\s*"?([a-z-]+)"?:/gm)].map((m) => m[1]).sort();
};

describe(`${GUIDE} row 1: page ids`, () => {
  test("each page that loads the script has the ids it looks up", () => {
    assert.deepEqual(pageIdBreaks([SCRIPT]), [], `Rule: ${GUIDE}, row 1.`);
  });

  test("a page without one id is rejected", () => {
    const [page] = loadersOf(SCRIPT);
    const [id] = idsLookedUp(script);
    assert.deepEqual(missingIds(script, read(page).replace(`id="${id}"`, 'id="other"')), [id]);
  });
});

/** Keys whose page is absent, does not load the script, or names another category. */
const keysWithoutPage = (keys, pageOf) =>
  keys.filter((key) => {
    const html = pageOf(key);
    return !html.includes(`<body data-category="${key}"`) || !html.includes(`src="/assets/js/${SCRIPT}"`);
  });

const resourcePage = (key) => {
  const rel = `${PAGE_DIR}/${key}.html`;
  return fs.existsSync(path.resolve(__dirname, "..", "..", rel)) ? read(rel) : "";
};

describe(`${GUIDE} row 2: one page for each list`, () => {
  test("each list key has its page", () => {
    const keys = listKeys(script);
    assert.ok(keys.length > 0, `The scan found no list key. Rule: ${GUIDE}, row 2.`);
    assert.deepEqual(keysWithoutPage(keys, resourcePage), [], `Rule: ${GUIDE}, row 2.`);
    assert.equal(loadersOf(SCRIPT).length, keys.length, `A page loads ${SCRIPT} for no list key. Rule: ${GUIDE}, row 2.`);
  });

  test("a page with another category is rejected", () => {
    const [key, other] = listKeys(script);
    assert.deepEqual(keysWithoutPage([key], () => resourcePage(other)), [key]);
  });
});

/** Row 3: the page script, its labels, the model and the CHECK hold one set of keys. */
function rowThreeHolds(scriptText, modelText, schemaText) {
  const keys = listKeys(scriptText);
  const same = (other) => other.join() === keys.join();
  return keys.length > 0 && same(labelKeys(scriptText)) && same(listKeys(modelText)) && same(checkKeys(schemaText));
}

describe(`${GUIDE} row 3: list keys`, () => {
  test("the script, the model and the schema agree", () => {
    assert.ok(rowThreeHolds(script, model, schema), `The list keys differ. Rule: ${GUIDE}, row 3.`);
  });

  test("a key that one side lacks is rejected", () => {
    assert.ok(!rowThreeHolds(script, model.replace("'manuscripts',", ""), schema));
    assert.ok(!rowThreeHolds(script.replace('manuscripts: "Manuscripts",', ""), model, schema));
    assert.ok(!rowThreeHolds(script, model, schema.replace("'manuscripts', 'sources'", "'sources'")));
  });
});
