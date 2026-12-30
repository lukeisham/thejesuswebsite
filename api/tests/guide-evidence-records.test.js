// Guide test for setup/ARCHITECTURE/evidence-records.md ("Cross-module behaviour", rows 1 to 5, 9, 11 to 16 and 19).
//
// This file does not test behaviour. It reads source files as text and fails
// when code breaks a rule that the guide states. The "each scan can fail" tests
// feed each check a broken copy.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const { read } = require("./helpers/page-contract");
const { isAgentAllowed } = require("../middleware/agent-key");

const GUIDE = "setup/ARCHITECTURE/evidence-records.md";
const model = read("api/models/evidence.model.js");
const schema = read("database/schema.sql");
const newPage = read("admin/evidence/new.html");
const editPage = read("admin/evidence/edit-[id].html");
const taxonomy = read("admin/assets/js/admin-timeline-taxonomy.js");
const listPage = read("frontend/evidence/index.html");
const listScript = read("frontend/assets/js/evidence-list.js");
const updateRecord = read("admin/assets/js/update-record.js");
const route = read("api/routes/evidence.js");
const checks = read("api/lib/evidence-update-checks.js");
const trinityField = read("admin/assets/js/admin-trinity-field.js");
const embed = read("api/scripts/embed-initial-data.js");
const scaffold = read("admin/assets/js/admin-editor-scaffold.js");
const agent = read("api/scripts/agent.js");

const sorted = (list) => [...list].sort();
const same = (a, b) => a.length > 0 && sorted(a).join() === sorted(b).join();
const quoted = (text) => [...text.matchAll(/["']([\w-]+)["']/g)].map((m) => m[1]);
const found = (text, pattern) => [...text.matchAll(pattern)].map((m) => m[1]);

// ── Row 1 ────────────────────────────────────────────────────────────────────

const tableColumns = (text) => {
  const body = text.match(/CREATE TABLE evidence \(([\s\S]*?)\n\);/)?.[1] ?? "";
  return found(body, /^\s{4}([a-z_]+)\s+(?:INTEGER|TEXT|REAL|DATETIME|BLOB)\b/gm);
};
const namedColumns = (text) => text.match(/const ALL_COLUMNS = "([^"]+)"/)?.[1].split(", ") ?? [];

describe(`${GUIDE} row 1: named columns`, () => {
  test("ALL_COLUMNS names every column of the table", () => {
    assert.ok(same(namedColumns(model), tableColumns(schema)), `ALL_COLUMNS differs from the evidence table. Rule: ${GUIDE}, row 1.`);
  });

  test("a missing column is rejected", () => {
    assert.ok(!same(namedColumns(model.replace("map_location, ", "")), tableColumns(schema)));
  });
});

// ── Row 2 ────────────────────────────────────────────────────────────────────

const LINK_ARRAYS = {
  mla_source_ids: "mlaSourceIds",
  identifier_ids: "identifierIds",
  link_evidence_ids: "linkEvidenceIds",
  link_context_ids: "linkContextIds",
};

const listsGuarded = (text) =>
  /if \(data\.resource_list_keys !== undefined \|\| data\.gospel_category !== undefined\) \{[^}]*?resourceModel\.setEvidenceLists\(/.test(text);

/** Row 2: each set is rewritten under its own guard, and the timeline save names no set. */
function rowTwoHolds(modelText, updateText) {
  const composite = modelText.match(/function updateComposite\([\s\S]*?\n}\n/)?.[0] ?? "";
  const save = updateText.match(/UpdateRecord\.saveEvent = [\s\S]*?\n};/)?.[0] ?? "";
  const guarded = Object.values(LINK_ARRAYS).every((name) =>
    new RegExp(`if \\(${name} !== undefined\\) \\{\\s*replaceLinks\\([^;]*?\\b${name},?\\s*\\);`).test(composite),
  );
  return (
    guarded &&
    listsGuarded(composite) &&
    composite.match(/replaceLinks\(/g).length === 4 &&
    save.includes("payload") &&
    !/_ids\b|resource_list_keys|gospel_category/.test(save)
  );
}

describe(`${GUIDE} row 2: partial saves`, () => {
  test("a save without a link array keeps the links", () => {
    assert.ok(rowTwoHolds(model, updateRecord), `A partial save can erase links. Rule: ${GUIDE}, row 2.`);
  });

  test("a rewrite without its guard is rejected", () => {
    assert.ok(!rowTwoHolds(model.replace("if (identifierIds !== undefined)", "if (true)"), updateRecord));
    assert.ok(!rowTwoHolds(model.replace("if (data.resource_list_keys !== undefined ||", "if (true ||"), updateRecord));
    assert.ok(!rowTwoHolds(model, updateRecord.replace("var payload = {};", "var payload = { identifier_ids: [] };")));
  });
});

// ── Rows 3 and 4 ─────────────────────────────────────────────────────────────

const checkValues = (text, column) =>
  quoted(text.match(new RegExp(`${column}\\s+TEXT CHECK \\(${column} IN \\(([^)]*)\\)`))?.[1] ?? "");
const selectValues = (html, id) =>
  found(html.match(new RegExp(`id="${id}"[\\s\\S]*?</select>`))?.[0] ?? "", /<option value="([^"]+)"/g);
const listValues = (html, variable) =>
  found(html.match(new RegExp(`var ${variable} = \\[([\\s\\S]*?)\\];`))?.[1] ?? "", /v: "([^"]+)"/g);
const taxonomyEras = (text) => found(text.match(/var ERAS = \[([\s\S]*?)\];/)?.[1] ?? "", /value: "([^"]+)"/g);
const periodEras = (text) => {
  const body = text.match(/var PERIODS_BY_ERA = \{([\s\S]*?)\n  \};/)?.[1] ?? "";
  return found(body, /^    "?([\w-]+)"?: \[/gm);
};
const chips = (html) => [...html.matchAll(/data-filter="([^"]+)"(?:\s+data-value="([^"]+)")?/g)].map((m) => m.slice(1));
const strayChips = (html, filter, allowed) =>
  chips(html).filter(([name, value]) => name === filter && !allowed.includes(value));

/** Rows 3 and 4: each list equals the CHECK, and each chip of the filter names a value in it. */
function choicesHold(column, lists, html, schemaText) {
  const allowed = checkValues(schemaText, column);
  const used = chips(html).some(([name]) => name === column);
  return lists.every((list) => same(list, allowed)) && used && strayChips(html, column, allowed).length === 0;
}

const eraLists = (a, b, c) => [
  selectValues(a, "evidence-timeline-era"), listValues(b, "eras"), taxonomyEras(c), periodEras(c),
];
const categoryLists = (a, b) => [selectValues(a, "evidence-gospel-category"), listValues(b, "gospelCats")];

describe(`${GUIDE} row 3: eras`, () => {
  test("the editors, the taxonomy, the chips and the CHECK agree", () => {
    assert.ok(
      choicesHold("timeline_era", eraLists(newPage, editPage, taxonomy), listPage, schema),
      `The eras differ. Rule: ${GUIDE}, row 3.`,
    );
  });

  test("a missing or unknown era is rejected", () => {
    const short = newPage.replace('<option value="PassionWeek">', "<option>");
    assert.ok(!choicesHold("timeline_era", eraLists(short, editPage, taxonomy), listPage, schema));
    const stray = listPage.replace('data-value="PassionWeek"', 'data-value="Easter"');
    assert.ok(!choicesHold("timeline_era", eraLists(newPage, editPage, taxonomy), stray, schema));
  });
});

describe(`${GUIDE} row 4: categories`, () => {
  test("the editors, the chips and the CHECK agree", () => {
    assert.ok(
      choicesHold("gospel_category", categoryLists(newPage, editPage), listPage, schema),
      `The categories differ. Rule: ${GUIDE}, row 4.`,
    );
  });

  test("a missing category is rejected", () => {
    const short = editPage.replace('v: "miracles"', 'v: ""');
    assert.ok(!choicesHold("gospel_category", categoryLists(newPage, short), listPage, schema));
  });
});

// ── Row 5 ────────────────────────────────────────────────────────────────────

/** Row 5: the model and the list script share the filter keys, and the chips use only those. */
function rowFiveHolds(modelText, scriptText, html) {
  const filters = quoted(modelText.match(/const VALID_FILTERS = \[([^\]]*)\]/)?.[1] ?? "");
  const read = quoted(scriptText.match(/function parseUrlFilters[\s\S]*?for \(const key of \[([^\]]*)\]/)?.[1] ?? "");
  const names = chips(html).map(([name]) => name);
  return same(filters, read) && names.length > 0 && names.every((n) => n === "all" || filters.includes(n));
}

describe(`${GUIDE} row 5: filter keys`, () => {
  test("the model, the list script and the chips agree", () => {
    assert.ok(rowFiveHolds(model, listScript, listPage), `The filter keys differ. Rule: ${GUIDE}, row 5.`);
  });

  test("a key that one side lacks is rejected", () => {
    const short = model.replace(/(const VALID_FILTERS = \[[^\]]*?)"timeline_period",/, "$1");
    assert.ok(!rowFiveHolds(short, listScript, listPage));
    assert.ok(!rowFiveHolds(model, listScript, listPage.replace('data-filter="map_location"', 'data-filter="place"')));
  });
});

// ── Pictures guide rows ─────────────────────────────────────────
{
  const fsPic = require("fs");
  const pathPic = require("path");
  const rootPic = pathPic.resolve(__dirname, "..", "..");
  const GUIDE_PIC = "setup/ARCHITECTURE/evidence-records.md";
  const FILES_PIC = {"model": "api/models/evidence.model.js", "modules": "setup/ARCHITECTURE/modules.json", "guide": "setup/ARCHITECTURE/evidence-records.md"};
  const readPic = (rel) => fsPic.readFileSync(pathPic.join(rootPic, rel), "utf8");
  const textsPic = () => Object.fromEntries(
    Object.entries(FILES_PIC).map(([key, rel]) => [key, readPic(rel)]));
  const holdsPic = (t) => (!t.model.includes("standardizeImage") && !t.model.includes("createDisplayCopy") &&
    t.model.includes("image_credit") &&
    JSON.parse(t.modules).modules.find((m) => m.name === "Pictures").files.includes("api/scripts/backfill-evidence-images.js") &&
    t.guide.includes("backfill is owned by Pictures"));
  describe(`${GUIDE_PIC} row 9: no direct intake names, backfill owned by Pictures`, () => {
    test("the scan finds the named files and the rule holds", () => {
      const t = textsPic();
      for (const [key, rel] of Object.entries(FILES_PIC)) {
        assert.ok(t[key].length > 0, `${rel}:1 is empty. Rule: ${GUIDE_PIC}, row 9: no direct intake names, backfill owned by Pictures.`);
      }
      assert.ok(holdsPic(t),
        `${Object.values(FILES_PIC)[0]}:1 breaks the rule. Rule: ${GUIDE_PIC}, row 9: no direct intake names, backfill owned by Pictures.`);
    });
    test("a broken copy is rejected", () => {
      const t = textsPic();
      for (const [key, from, to] of [["model", "image_credit", "image_caption_only"]]) {
        assert.ok(t[key].includes(from),
          `${FILES_PIC[key]}:1 lacks "${from}", so the fail-proof cannot run. Rule: ${GUIDE_PIC}, row 9: no direct intake names, backfill owned by Pictures.`);
        assert.ok(!holdsPic({ ...t, [key]: t[key].replaceAll(from, to) }),
          `The check accepted a broken ${FILES_PIC[key]}. Rule: ${GUIDE_PIC}, row 9: no direct intake names, backfill owned by Pictures.`);
      }
    });
  });
}

// ── Row 11 ───────────────────────────────────────────────────────────────────

/** The persons the route accepts, the editor offers and the CHECK stores. */
const personLists = (routeText, fieldText, schemaText) => [
  quoted(routeText.match(/const TRINITY_PERSONS = \[([^\]]*)\]/)?.[1] ?? ""),
  found(fieldText.match(/const PERSONS = \{([^}]*)\}/)?.[1] ?? "", /"([\w-]+)":/g),
  quoted(schemaText.match(/CHECK \(trinity_person IN \(([^)]*)\)\)/)?.[1] ?? ""),
];
const personsAgree = (lists) => lists.every((list) => same(list, lists[0]));

describe(`${GUIDE} row 11: persons of the Trinity`, () => {
  test("the route, the editor element and the CHECK hold the same persons", () => {
    assert.ok(personsAgree(personLists(checks, trinityField, schema)), `The persons differ. Rule: ${GUIDE}, row 11.`);
  });

  test("a person missing from one side is rejected", () => {
    assert.ok(!personsAgree(personLists(checks.replace('"son", ', ""), trinityField, schema)));
  });
});

// ── Row 14 ───────────────────────────────────────────────────────────────────

const eventLists = (libText, fieldText, schemaText) => [
  found(libText, /key: "([\w-]+)"/g),
  found(fieldText.match(/const GROUP_LABELS = \{([^}]*)\}/)?.[1] ?? "", /"([\w-]+)":/g),
  quoted(schemaText.match(/CHECK \(event_group IN \(([^)]*)\)\)/)?.[1] ?? ""),
];
const eventsAgree = (lists) => lists[0].length > 0 && lists.every((list) => same(list, lists[0]));

describe(`${GUIDE} row 14: event subcategories`, () => {
  const lib = read("api/lib/event-groups.js");
  const field = read("admin/assets/js/admin-event-group-field.js");

  test("the library, the editor element and the CHECK hold the same keys", () => {
    assert.ok(eventsAgree(eventLists(lib, field, schema)), `The subcategories differ. Rule: ${GUIDE}, row 14.`);
  });

  test("a key missing from one side is rejected", () => {
    assert.ok(!eventsAgree(eventLists(lib.replace('key: "in-the-shadow"', ""), field, schema)));
  });
});

// ── Row 12 ───────────────────────────────────────────────────────────────────

const listOrder = (modelText, embedText) => [
  modelText.match(/function getAllPublished\([\s\S]*?ORDER BY ([^\n`]+)/)?.[1].replaceAll("evidence.", "").trim(),
  embedText.match(/scriptId: "evidence-list-data"[\s\S]*?ORDER BY ([^\n`]+)/)?.[1].trim(),
];
const ordersHold = (lists) => lists.every((order) => order === "created_at DESC, id DESC");

describe(`${GUIDE} row 12: list order`, () => {
  test("the list read and the first-paint query share a total order", () => {
    assert.ok(ordersHold(listOrder(model, embed)), `The list orders differ. Rule: ${GUIDE}, row 12.`);
  });

  test("a side without the id is rejected", () => {
    assert.ok(!ordersHold(listOrder(model.replace(", evidence.id DESC", ""), embed)));
    assert.ok(!ordersHold(listOrder(model, embed.replace(", id DESC", ""))));
  });
});

// ── Row 13 ───────────────────────────────────────────────────────────────────

const sendsVersion = (editText, scaffoldText, agentText) =>
  editText.includes("version_update: data.version_update") &&
  scaffoldText.includes("config.data.version_update = saved.version_update") &&
  agentText.includes("json.version_update = record.version_update");

describe(`${GUIDE} row 13: version check`, () => {
  test("the edit page and the agent send the version that they read", () => {
    assert.ok(sendsVersion(editPage, scaffold, agent), `A save sends no version. Rule: ${GUIDE}, row 13.`);
  });

  test("a sender without the version is rejected", () => {
    assert.ok(!sendsVersion(editPage.replace("version_update:", "other:"), scaffold, agent));
    assert.ok(!sendsVersion(editPage, scaffold.replace("config.data.version_update =", ""), agent));
    assert.ok(!sendsVersion(editPage, scaffold, agent.replace("json.version_update =", "")));
  });
});

// ── Row 15 ───────────────────────────────────────────────────────────────────

const agentReachesBatch = (routeText, allows) =>
  routeText.includes('router.post("/batch", requireAuth') && allows("POST", "/evidence/batch");

describe(`${GUIDE} row 15: the agent key and the batch route`, () => {
  test("the key may send a batch to the route", () => {
    assert.ok(agentReachesBatch(route, isAgentAllowed), `The agent key cannot send a batch. Rule: ${GUIDE}, row 15.`);
  });

  test("a closed or moved route is rejected", () => {
    assert.ok(!agentReachesBatch(route, () => false));
    assert.ok(!agentReachesBatch(route.replace('"/batch"', '"/bulk"'), isAgentAllowed));
  });
});

// ── Row 16 ───────────────────────────────────────────────────────────────────

const categoryPages = { "admin/evidence/new.html": newPage, "admin/evidence/edit-[id].html": editPage };
// Each pattern names the category select itself, because both pages hold other selects.
const keepsSelect = (text) =>
  /<select\b[^>]*?\bid="evidence-gospel-category"|addSelectField\(\w+, \{\s*id: "ev-gospel-cat",/.test(text) &&
  text.includes("evidence-category-field");

describe(`${GUIDE} row 16: the category select stays behind the buttons`, () => {
  test("both editors hold the select and the buttons", () => {
    for (const [page, text] of Object.entries(categoryPages)) {
      assert.ok(keepsSelect(text), `${page}: the category select or its buttons are missing. Rule: ${GUIDE}, row 16.`);
    }
  });

  test("a page without the buttons or the select is rejected", () => {
    assert.ok(!keepsSelect(editPage.replaceAll("evidence-category-field", "")));
    assert.ok(!keepsSelect(editPage.replace('id: "ev-gospel-cat",', 'id: "ev-other",')));
    assert.ok(!keepsSelect(newPage.replace('id="evidence-gospel-category"', 'id="evidence-other"')));
  });
});

// ── Row 19 ───────────────────────────────────────────────────────────────────

const quotedStrings = (text) => [...text.matchAll(/"([^"]+)"/g)].map((match) => match[1]);
const stopsBlock = (text) => text.match(/const STOP_PERIODS = \{([\s\S]*?)\n\};/)?.[1] ?? "";
const stopKeys = (text) => [...stopsBlock(text).matchAll(/^\s*"([^"]+)":/gm)].map((match) => match[1]);
const placedPeriods = (text) => {
  const lists = [...stopsBlock(text).matchAll(/\[([\s\S]*?)\]/g)].map((match) => match[1]);
  lists.push(text.match(/const OUTSIDE_PERIODS = \[([\s\S]*?)\];/)?.[1] ?? "");
  return lists.flatMap(quotedStrings).sort();
};
const eraPeriods = (text) =>
  [...(text.match(/const PERIODS_BY_ERA = \{([\s\S]*?)\n\};/)?.[1] ?? "").matchAll(/\[([\s\S]*?)\]/g)]
    .flatMap((match) => quotedStrings(match[1]))
    .sort();
const groupKeys = (text) => [...text.matchAll(/key: "([^"]+)"/g)].map((match) => match[1]);

const lifeStops = read("api/lib/life-stops.js");
const rowNineteenHolds = (stopsText) => {
  const periods = eraPeriods(read("api/lib/timeline-periods.js"));
  const keys = groupKeys(read("api/lib/event-groups.js"));
  return periods.length > 0 && keys.length > 0 &&
    JSON.stringify(placedPeriods(stopsText)) === JSON.stringify(periods) &&
    JSON.stringify(stopKeys(stopsText)) === JSON.stringify(keys);
};

describe(`${GUIDE} row 19: the stops of the site map`, () => {
  test("every period is placed and every stop is an event group", () => {
    assert.ok(rowNineteenHolds(lifeStops), `api/lib/life-stops.js misses a period or a stop key. Rule: ${GUIDE}, row 19.`);
  });

  test("a missing period or a renamed stop is rejected", () => {
    assert.ok(!rowNineteenHolds(lifeStops.replace('"ReturnOfJesus",', "")));
    assert.ok(!rowNineteenHolds(lifeStops.replace('"in-the-shadow":', '"shadow":')));
  });
});
