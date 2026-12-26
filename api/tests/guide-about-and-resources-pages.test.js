// Guide test for setup/ARCHITECTURE/about-and-resources-pages.md ("Cross-module behaviour", rows 1 to 5, 7, 9 and 10).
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

// Row 2 exception: these list pages render their rows and filters from their own script.
const OWN_SCRIPT_PAGES = {
  places: "places.js",
  sites: "sites.js",
};
const PAGE_DIR = "frontend/resources";
const script = read(`frontend/assets/js/${SCRIPT}`);
const model = read("api/models/resource.model.js");
const schema = read("database/schema.sql");
const css = read("frontend/assets/css/pages/resources.css");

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

  test("each exception names a list key with a page and a script", () => {
    const keys = listKeys(script);
    for (const key of Object.keys(OWN_SCRIPT_PAGES)) {
      assert.ok(keys.includes(key), `The exception ${key} is not a list key. Rule: ${GUIDE}, row 1.`);
      assert.ok(resourcePage(key).includes(`src="/assets/js/${scriptOf(key)}"`), `The exception ${key} has no page that loads its script. Rule: ${GUIDE}, row 1.`);
    }
  });
});

const scriptOf = (key) => (Object.hasOwn(OWN_SCRIPT_PAGES, key) ? OWN_SCRIPT_PAGES[key] : SCRIPT);

/** Keys whose page is absent, does not load its script, or names another category. */
const keysWithoutPage = (keys, pageOf) =>
  keys.filter((key) => {
    const html = pageOf(key);
    return !html.includes(`<body data-category="${key}"`) || !html.includes(`src="/assets/js/${scriptOf(key)}"`);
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
    assert.equal(loadersOf(SCRIPT).length, keys.length - Object.keys(OWN_SCRIPT_PAGES).length, `A page loads ${SCRIPT} for no list key. Rule: ${GUIDE}, row 2.`);
  });

  test("a page with another category is rejected", () => {
    const [key, other] = listKeys(script);
    assert.deepEqual(keysWithoutPage([key], () => resourcePage(other)), [key]);
  });
});

/** Row 3: the page script and its labels hold the model/CHECK keys minus the legacy manuscripts key. */
function rowThreeHolds(scriptText, modelText, schemaText) {
  const keys = listKeys(scriptText);
  const withoutManuscripts = (other) => other.filter((key) => key !== "manuscripts").join() === keys.join();
  return (
    keys.length > 0 &&
    !keys.includes("manuscripts") &&
    labelKeys(scriptText).join() === keys.join() &&
    withoutManuscripts(listKeys(modelText)) &&
    withoutManuscripts(checkKeys(schemaText))
  );
}

describe(`${GUIDE} row 3: list keys`, () => {
  test("the script, the model and the schema agree", () => {
    assert.ok(rowThreeHolds(script, model, schema), `The list keys differ. Rule: ${GUIDE}, row 3.`);
  });

  test("a key that one side lacks is rejected", () => {
    assert.ok(!rowThreeHolds(script, model.replace("'parables',", ""), schema));
    assert.ok(!rowThreeHolds(script.replace('parables: "Parables",', ""), model, schema));
    assert.ok(!rowThreeHolds(script, model, schema.replace("'parables', 'objects'", "'objects'")));
    assert.ok(!rowThreeHolds(script.replace('"sources",', '"manuscripts", "sources",'), model, schema));
  });
});

// ── Row 5 ────────────────────────────────────────────────────────────────────

const predictionArrowHolds = (guideText, scriptText, modelText, cssText) =>
  guideText.includes("secondary_verse") &&
  guideText.includes("`ot-predictions`") &&
  modelText.includes("AS secondary_verse") &&
  scriptText.includes("secondary_verse") &&
  scriptText.includes('listKey !== "ot-predictions"') &&
  scriptText.includes("resource-verse-arrow") &&
  cssText.includes(".resource-verse-arrow");

describe(`${GUIDE} row 5: the prediction arrow`, () => {
  test("only the OT predictions list renders the secondary verse, after an arrow", () => {
    assert.ok(predictionArrowHolds(read(GUIDE), script, model, css), `Rule: ${GUIDE}, row 5.`);
  });

  test("a missing gate, arrow or secondary verse is rejected", () => {
    const guide = read(GUIDE);
    assert.ok(!predictionArrowHolds(guide, script.replace('listKey !== "ot-predictions"', "false"), model, css));
    assert.ok(!predictionArrowHolds(guide, script.replaceAll("resource-verse-arrow", "resource-verse"), model, css));
    assert.ok(!predictionArrowHolds(guide, script, model.replace("AS secondary_verse", "AS other"), css));
    assert.ok(!predictionArrowHolds(guide, script, model, css.replace(".resource-verse-arrow", ".resource-verse")));
  });
});

// ── Manuscripts ─────────────────────────────────────────────────────────────────
const fsMs = require("fs");
const pathMs = require("path");
const readMs = (rel) => {
  const full = pathMs.resolve(__dirname, "..", "..", rel);
  return fsMs.existsSync(full) ? fsMs.readFileSync(full, "utf8") : "";
};
const lineMs = (text, needle) => {
  const at = text.indexOf(needle);
  return at === -1 ? "not found" : text.slice(0, at).split("\n").length;
};
const msgMs = (rule, file, text, needle) =>
  `${file}:${lineMs(text, needle)} lacks "${needle}". Rule: ${GUIDE}, ${rule}.`;

const MS_PAGE = "frontend/resources/manuscripts.html";
const MS_SCRIPT = "frontend/assets/js/manuscripts.js";
const manuscriptsPageHolds = (html, js) =>
  html.includes('src="/assets/js/manuscripts.js"') &&
  !html.includes('src="/assets/js/resources.js"') &&
  js.includes("manuscript-") &&
  idsLookedUp(js).length > 0 &&
  missingIds(js, html).length === 0;

describe(`${GUIDE} row 4: the manuscripts page`, () => {
  test("manuscripts.html loads manuscripts.js with every id it looks up", () => {
    const html = readMs(MS_PAGE);
    const js = readMs(MS_SCRIPT);
    assert.ok(manuscriptsPageHolds(html, js), msgMs("row 4", MS_SCRIPT, js, "manuscript-"));
  });
  test("the generic renderer, or a missing id, is rejected", () => {
    const html = readMs(MS_PAGE);
    const js = readMs(MS_SCRIPT);
    assert.ok(!manuscriptsPageHolds(html.replace('src="/assets/js/manuscripts.js"', 'src="/assets/js/resources.js"'), js));
    const [id] = idsLookedUp(js);
    if (id) assert.ok(!manuscriptsPageHolds(html.replace(`id="${id}"`, 'id="other"'), js));
  });
});

const PARABLES_SEARCH = "frontend/assets/js/parables-search.js";
const readsBothVerses = (js) => /VERSE_FIELDS = \["primary_verse", "secondary_verse"\]/.test(js);

describe(`${GUIDE} row 7: the Parables search`, () => {
  test("it reads both verses, and resources.js mounts it for parables", () => {
    assert.ok(readsBothVerses(read(PARABLES_SEARCH)), `${PARABLES_SEARCH} does not read both verses. Rule: ${GUIDE}, row 7.`);
    assert.match(script, /parables: \{ create: createParablesSearch/, `Rule: ${GUIDE}, row 7.`);
  });
  test("a search on the primary verse alone is rejected", () => {
    assert.equal(readsBothVerses(read(PARABLES_SEARCH).replace(', "secondary_verse"]', "]")), false);
  });
});

const SERMONS_SEARCH = "frontend/assets/js/sermons-search.js";
const categoriesAreStored = (js, sql) =>
  ["sermons", "aphorisms", "discourses"].every((value) => js.includes(`["${value}", "${value}"]`) && sql.includes(`'${value}'`));

describe(`${GUIDE} row 9: the Sermons & Sayings search`, () => {
  test("its categories are stored ones, and resources.js mounts it", () => {
    assert.ok(categoriesAreStored(read(SERMONS_SEARCH), read("database/schema.sql")), `Rule: ${GUIDE}, row 9.`);
    assert.match(script, /"sermons-and-sayings": \{ create: createSermonsSearch/, `Rule: ${GUIDE}, row 9.`);
  });
  test("a category the schema does not hold is rejected", () => {
    const sql = read("database/schema.sql").replaceAll("'aphorisms'", "'sayings'");
    assert.equal(categoriesAreStored(read(SERMONS_SEARCH), sql), false);
  });
});

// ── Row 10 ───────────────────────────────────────────────────────────────────

const LIST_SEARCH = "frontend/assets/js/list-search.js";
const OWN_SEARCH_KEYS = ["sermons-and-sayings", "parables", "people"];
// Lists that the guide row arranges by book in place of a search.
const BOOK_GROUPED_KEYS = ["objects"];
const nounKeys = (js) => {
  const body = js.match(/export const LIST_NOUNS = \{([\s\S]*?)\n\};/)?.[1] ?? "";
  return [...body.matchAll(/^\s*"?([a-z-]+)"?:/gm)].map((m) => m[1]);
};
const keysWithoutSearch = (scriptText, searchText) => {
  const searched = new Set([...nounKeys(searchText), ...OWN_SEARCH_KEYS, ...BOOK_GROUPED_KEYS, ...Object.keys(OWN_SCRIPT_PAGES)]);
  return listKeys(scriptText).filter((key) => !searched.has(key));
};

describe(`${GUIDE} row 10: a search on each list`, () => {
  test("each list that the script renders has a sentence search", () => {
    assert.ok(nounKeys(read(LIST_SEARCH)).length > 0, `The scan found no noun. Rule: ${GUIDE}, row 10.`);
    assert.deepEqual(keysWithoutSearch(script, read(LIST_SEARCH)), [], `${LIST_SEARCH} lacks a list. Rule: ${GUIDE}, row 10.`);
  });
  test("the book-grouped lists are the ones resources.js names", () => {
    const named = script.match(/const BOOK_GROUPED_KEYS = (\[[^\]]*\]);/)?.[1] ?? "[]";
    assert.deepEqual(JSON.parse(named), BOOK_GROUPED_KEYS, `Rule: ${GUIDE}, row 10.`);
  });
  test("the lists with no word box are the ones the row names", () => {
    const named = read(LIST_SEARCH).match(/const NO_WORD_BOX = (\[[^\]]*\]);/)?.[1] ?? "[]";
    assert.deepEqual(JSON.parse(named), ["internal-witnesses", "external-witnesses", "ot-verses", "miracles", "events"], `Rule: ${GUIDE}, row 10.`);
  });
  test("a list with no noun is rejected", () => {
    assert.deepEqual(keysWithoutSearch(script, read(LIST_SEARCH).replace('sources: "sources",', "")), ["sources"]);
  });
});
