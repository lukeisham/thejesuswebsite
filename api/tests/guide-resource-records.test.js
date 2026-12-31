// Guide test for setup/ARCHITECTURE/resource-records.md ("Cross-module behaviour", rows 1 to 3, 5 to 8, 10 to 12, 14, 15 and 19).
//
// This file does not test behaviour. It reads source files as text and fails
// when code breaks a rule that the guide states. The "is rejected" tests feed
// each check a broken copy.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const { read } = require("./helpers/page-contract");

const GUIDE = "setup/ARCHITECTURE/resource-records.md";
const schema = read("database/schema.sql");
const topic = read("admin/assets/js/admin-resources-topic.js");
const pen = read("admin/assets/js/admin-resources-pen.js");
const indexPage = read("admin/resources/index.html");
const listsField = read("admin/assets/js/admin-resource-lists-field.js");
const migration = read("database/migrations/055_add_resource_evidence_link.sql");
const junctions = read("api/models/relations/junctions.js");
const identifiersModel = read("api/models/identifiers.model.js");

const found = (text, pattern) => [...text.matchAll(pattern)].map((m) => m[1]);
const block = (text, pattern) => text.match(pattern)?.[1] ?? "";
const same = (a, b) => a.length > 0 && [...a].sort().join() === [...b].sort().join();

// ── Row 1 ────────────────────────────────────────────────────────────────────

const checkKeys = found(block(schema, /list_key IN \(([\s\S]*?)\)/), /'([\w-]+)'/g);
const arrayKeys = (text) => found(block(text, /const VALID_LIST_KEYS = \[([\s\S]*?)\];/), /"([\w-]+)"/g);
const labelKeys = (text) => found(block(text, /const CATEGORY_LABELS = \{([\s\S]*?)\};/), /"([\w-]+)":/g);

const fieldKeys = (text) => found(block(text, /const LIST_LABELS = \{([\s\S]*?)\};/), /"([\w-]+)":/g);

const keySources = { topic, pen, indexPage, listsField };
const keysAgree = ({ topic: t, pen: p, indexPage: i, listsField: f }) =>
  [arrayKeys(t), labelKeys(t), labelKeys(p), arrayKeys(i)].every((list) => same(list, checkKeys)) &&
  // Row 1 exception: the lists field omits the derived lists.
  same(fieldKeys(f), checkKeys.filter((key) => !["manuscripts", "places", "sites", "sources", "internal-witnesses", "external-witnesses", "apologetics", "world-events"].includes(key)));

describe(`${GUIDE} row 1: list keys`, () => {
  test("each admin copy equals the CHECK", () => {
    assert.ok(keysAgree(keySources), `The list keys differ. Rule: ${GUIDE}, row 1.`);
  });

  for (const name of Object.keys(keySources)) {
    test(`a missing key in ${name} is rejected`, () => {
      const short = keySources[name].replace('"parables"', '""');
      assert.ok(!keysAgree({ ...keySources, [name]: short }));
    });
  }
});

// ── Row 2 ────────────────────────────────────────────────────────────────────

const columnList = (text, name) =>
  block(text, new RegExp(`const ${name} = ["']([^"']+)["']`)).replace(/\bi\./g, "").split(", ");

const columnsAgree = (joined, listed) =>
  same(columnList(joined, "IDENTIFIER_COLUMNS"), columnList(listed, "ALL_COLUMNS"));

describe(`${GUIDE} row 2: identifier columns`, () => {
  test("the linked read and the listed read name the same columns", () => {
    assert.ok(columnsAgree(junctions, identifiersModel), `The identifier columns differ. Rule: ${GUIDE}, row 2.`);
  });

  test("a missing column is rejected", () => {
    assert.ok(!columnsAgree(junctions.replace("i.isbn_book_title, ", ""), identifiersModel));
  });
});

// ── Row 3 ────────────────────────────────────────────────────────────────────

const linkStatements = (text) =>
  [/CREATE UNIQUE INDEX (?:IF NOT EXISTS )?idx_resources_evidence_list[^;]*;/, /CREATE TRIGGER (?:IF NOT EXISTS )?resources_evidence_sync[\s\S]*?END;/]
    .map((pattern) => (text.match(pattern)?.[0] ?? "").replace("IF NOT EXISTS ", ""));

const linkAgrees = (schemaText, migrationText) =>
  linkStatements(schemaText).every((statement, i) => statement !== "" && statement === linkStatements(migrationText)[i]);

describe(`${GUIDE} row 3: linked rows`, () => {
  test("schema.sql and the migration hold the same index and trigger", () => {
    assert.ok(linkAgrees(schema, migration), `The evidence link differs. Rule: ${GUIDE}, row 3.`);
  });

  test("a changed trigger is rejected", () => {
    assert.ok(!linkAgrees(schema, migration.replace("published_draft = NEW.published_draft", "published_draft = 1")));
  });
});

// ── Row 5 ────────────────────────────────────────────────────────────────────

const ranking = read("admin/assets/js/admin-ranking.js");

const idsAreNumbers = (topicText, rankingText) =>
  /id: Number\(el\.dataset\.id\)/.test(rankingText) &&
  /id: lastNewId,/.test(topicText) &&
  !/id: ["'`]/.test(topicText);

describe(`${GUIDE} row 5: row ids`, () => {
  test("an unsaved row has a number id", () => {
    assert.ok(idsAreNumbers(topic, ranking), `A row id is not a number. Rule: ${GUIDE}, row 5.`);
  });

  test("a text id is rejected", () => {
    assert.ok(!idsAreNumbers(topic.replace("id: lastNewId,", 'id: "new_" + Date.now(),'), ranking));
  });
});

// ── Row 10 ───────────────────────────────────────────────────────────────────

const resourceModelSource = read("api/models/resource.model.js");
const resourcesTable = block(schema, /CREATE TABLE resources \(([\s\S]*?)\n\);/);

const versesComeFromRecord = (modelText, tableText) =>
  ["primary_verse", "secondary_verse"].every((column) =>
    modelText.includes(`(SELECT ${column} FROM evidence WHERE evidence.id = resources.evidence_id) AS ${column}`)) &&
  !["primary_verse", "secondary_verse"].some((column) => tableText.includes(column));

describe(`${GUIDE} row 10: verses come from the evidence record`, () => {
  test("the model reads both verses from the record and the resources table stores neither", () => {
    assert.ok(versesComeFromRecord(resourceModelSource, resourcesTable), `Rule: ${GUIDE}, row 10.`);
  });

  test("a copied verse column or a missing read is rejected", () => {
    assert.ok(!versesComeFromRecord(
      resourceModelSource.replace("(SELECT secondary_verse FROM evidence WHERE evidence.id = resources.evidence_id) AS secondary_verse", "resource_title"),
      resourcesTable,
    ));
    assert.ok(!versesComeFromRecord(resourceModelSource, `${resourcesTable}\n    secondary_verse TEXT,`));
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

const MS_MODEL = "api/models/manuscripts.model.js";
const MS_PREDICATE = "manuscript_number IS NOT NULL OR manuscript_title IS NOT NULL";
const predicateOnce = (model) => model.split(MS_PREDICATE).length === 2;
const derivedList = (model) =>
  predicateOnce(model) &&
  /published_draft/.test(model) &&
  /manuscript_date_start_year/.test(model) &&
  !/FROM\s+resources\b/i.test(model);
const anchorIn = (text) =>
  text.includes("/resources/manuscripts.html#manuscript-") ||
  (text.includes("manuscriptEntryHref") && text.includes("getIdentifierLabel"));
const manualRefused = (model, route, publish) =>
  [model, route, publish].every((text) => /["']manuscripts["']/.test(text)) &&
  route.includes("INVALID_LIST_KEY");

describe(`${GUIDE} rows 6 to 8: manuscripts registry`, () => {
  test("row 6: one predicate, published chronological list, no manual rows", () => {
    const model = readMs(MS_MODEL);
    assert.ok(derivedList(model), msgMs("row 6", MS_MODEL, model, MS_PREDICATE));
  });
  test("row 6: a second predicate or a manual-row read is rejected", () => {
    const model = readMs(MS_MODEL);
    assert.ok(!derivedList(`${model}\n${MS_PREDICATE}`));
    assert.ok(!derivedList(`${model}\nSELECT * FROM resources`));
  });
  for (const file of ["frontend/assets/js/utils/rich-text.js", "frontend/assets/js/evidence-detail.js"]) {
    test(`row 7: ${file} links a manuscript to its entry anchor`, () => {
      const text = readMs(file);
      assert.ok(anchorIn(text), msgMs("row 7", file, text, "/resources/manuscripts.html#manuscript-"));
    });
    test(`row 7: ${file} without the anchor is rejected`, () => {
      assert.ok(!anchorIn(readMs(file).replaceAll("/resources/manuscripts.html#manuscript-", "/elsewhere#").replaceAll("manuscriptEntryHref", "entryHref")));
    });
  }
  test("row 8: model, route and publish route refuse manual manuscripts rows", () => {
    const model = readMs("api/models/resource.model.js");
    const route = readMs("api/routes/resources.js");
    const publish = readMs("api/routes/publish.js");
    assert.ok(
      manualRefused(model, route, publish),
      msgMs("row 8", "api/routes/publish.js", publish, "manuscripts"),
    );
  });
  test("row 8: a publish route with no manuscripts refusal is rejected", () => {
    const publish = readMs("api/routes/publish.js").replaceAll("manuscripts", "manual-list");
    assert.ok(!manualRefused(readMs("api/models/resource.model.js"), readMs("api/routes/resources.js"), publish));
  });
});

// ── Row 20 ───────────────────────────────────────────────────────────────────

describe(`${GUIDE} row 20: library IDs`, () => {
  const ROUTE = "api/routes/manuscripts.js";
  const LINKS = "frontend/assets/js/utils/rich-text.js";
  const EDITOR = "admin/manuscripts/index.html";
  const shapeAfter = (text, key) => new RegExp(`\\b${key}: \\[?\\s*(/\\^.*?\\$/)`).exec(text)?.[1];

  for (const key of ["csntm_id", "dss_id"]) {
    test(`the route and the links hold one shape for ${key}`, () => {
      const route = readMs(ROUTE);
      const shape = shapeAfter(route, key);
      assert.ok(shape, msgMs("row 20", ROUTE, route, `${key}:`));
      assert.equal(shapeAfter(readMs(LINKS), key), shape, msgMs("row 20", LINKS, readMs(LINKS), `${key}:`));
    });
    test(`the editor has a box for ${key}`, () => {
      const editor = readMs(EDITOR);
      assert.ok(editor.includes(`name="${key}"`), msgMs("row 20", EDITOR, editor, `name="${key}"`));
    });
  }
});

// ── Row 12 ───────────────────────────────────────────────────────────────────

describe(`${GUIDE} row 12: the whole-name rule`, () => {
  const holds = (text) => /\(\?<!\[\\{1,2}p\{L\}\\{1,2}p\{N\}\]\)/.test(text);

  test("the citation count and the name links bound a name the same way", () => {
    for (const file of [MS_MODEL, "frontend/assets/js/utils/rich-text.js"]) {
      assert.ok(holds(read(file)), `${file} lost the whole-name rule. Rule: ${GUIDE}, row 12.`);
    }
    assert.ok(!holds("new RegExp(name)"));
  });
});

// ── Row 11 ───────────────────────────────────────────────────────────────────

const typeSources = {
  schema,
  model: read("api/models/manuscripts.model.js"),
  editor: read("admin/manuscripts/index.html"),
  page: read("frontend/assets/js/manuscripts.js"),
  styles: read("frontend/assets/css/pages/resources.css"),
  search: read("frontend/resources/manuscripts.html"),
};

const typesAgree = ({ schema: s, model, editor, page, styles, search }) => {
  const stored = found(block(s, /manuscript_type IN \(([^)]*)\)/), /'([\w-]+)'/g);
  const select = block(editor, /<select[^>]*id="ms-type"[^>]*>([\s\S]*?)<\/select>/);
  const classes = block(page, /const TYPE_CLASSES = new Map\(\[([\s\S]*?)\]\);/);
  return (
    same(found(block(model, /const MANUSCRIPT_TYPES = \[([^\]]*)\]/), /"([\w-]+)"/g), stored) &&
    same(found(select, /value="([\w-]+)"/g), stored) &&
    same(found(block(search, /<select[^>]*id="manuscripts-type"[^>]*>([\s\S]*?)<\/select>/), /value="([\w-]+)"/g), stored) &&
    same(found(classes, /\["([\w-]+)",/g), stored) &&
    stored.every((type) => styles.includes(`.manuscript-item--${type} {`))
  );
};

describe(`${GUIDE} row 11: manuscript types`, () => {
  test("schema, model, editor, pages and styles name the same types", () => {
    assert.ok(typesAgree(typeSources), `The manuscript types differ. Rule: ${GUIDE}, row 11.`);
  });

  for (const name of Object.keys(typeSources)) {
    test(`a renamed type in ${name} is rejected`, () => {
      const broken = typeSources[name].replace(/(['"-])papyrus\b/, "$1vellum");
      assert.ok(!typesAgree({ ...typeSources, [name]: broken }));
    });
  }
});

test("row 15: the People headings are the same in the library, the schema and the editor", () => {
    const { PEOPLE_GROUPS } = require("../lib/people-groups");
    const keys = PEOPLE_GROUPS.map((group) => group.key);
    const check = /people_group\s+TEXT CHECK \(people_group IN \(([^)]*)\)/.exec(schema)?.[1] ?? "";
    const labels = /GROUP_LABELS = \{([\s\S]*?)\};/.exec(listsField)?.[1] ?? "";

    assert.deepStrictEqual([...check.matchAll(/'([^']+)'/g)].map((m) => m[1]), keys,
        "Row 15: the people_group CHECK in database/schema.sql differs (setup/ARCHITECTURE/resource-records.md)");
    assert.deepStrictEqual(
        [...labels.matchAll(/"([^"]+)": "([^"]+)"/g)].map((m) => ({ key: m[1], title: m[2] })), PEOPLE_GROUPS,
        "Row 15: GROUP_LABELS in admin-resource-lists-field.js differs (setup/ARCHITECTURE/resource-records.md)");
});

test("row 14: the list sort knows each book spelling that the site links", () => {
    const { versePosition } = require("../lib/verse-order");
    const source = read("frontend/assets/js/utils/verse-links.js");
    const block = /BOOK_FORMS = \[([\s\S]*?)\];/.exec(source)?.[1] ?? "";
    const forms = [...block.matchAll(/"([^"]+)"/g)].map((match) => match[1]);

    assert.ok(forms.length > 66, "BOOK_FORMS was not found in verse-links.js");
    assert.deepStrictEqual(
        forms.filter((form) => versePosition(`${form} 1:1`) === Infinity), [],
        "Row 14: api/lib/verse-order.js lacks a book spelling (setup/ARCHITECTURE/resource-records.md)",
    );
});

test("row 19: the ID index is hidden from readers, named to agents and links like the site", () => {
    const fs = require("fs");
    const path = require("path");
    const { registryAddress } = require("../routes/id-index");
    const { registryHref } = require("../../frontend/assets/js/utils/rich-text.js");
    const rule = `Row 19 of ${GUIDE}`;

    assert.match(read("api/routes/id-index.js"), /<meta name="robots" content="noindex">/, rule);
    for (const file of ["frontend/llms.txt", "frontend/.well-known/llms.txt"]) assert.match(read(file), /\/api\/id-index/, rule);
    assert.doesNotMatch(read("frontend/sitemap.xml"), /id-index/, rule);
    const frontend = path.resolve(__dirname, "..", "..", "frontend");
    const linking = fs.readdirSync(frontend, { recursive: true })
        .filter((file) => /\.(html|js)$/.test(file))
        .filter((file) => fs.readFileSync(path.join(frontend, file), "utf8").includes("id-index"));
    assert.deepStrictEqual(linking, [], rule);

    const samples = {
        pleiades_number: "1", viaf_number: "1", orcid_id: "0000-0000-0000-0001", wikidata_id: "Q1",
        trismegistos_number: "1", trismegistos_person_number: "1", isbn: "978-0-00-000000-2", doi: "10.1234/a b",
        eamena_number: "1", lgpn_id: "1", pir_reference: "1", manuscript_ga_number: "L5",
        edh_id: "HD000001", phi_number: "1", edr_id: "EDR000001", edb_number: "1", hgv_number: "1", ddbdp_id: "p.test;1;2", rpc_number: "1/2", diktyon_id: "1", cil_reference: "X 1",
    };
    for (const [kind, value] of Object.entries(samples)) {
        assert.strictEqual(registryAddress(kind, value), registryHref(kind, value), `${rule}: ${kind}`);
    }
});

test("row 22: every identifier number has a form group and a row in the types table", () => {
    const { IDENTIFIER_KINDS } = require("../lib/record-identifiers");
    const form = read("admin/assets/js/admin-identifiers.js");
    const table = read("admin/identifiers/index.html");
    const rule = `Row 22 of ${GUIDE}`;
    // These rows say what the number is of, not the kind alone.
    const rowNames = { IAA: "IAA site number", "Chinese historical": "Chinese historical number" };

    assert.ok(IDENTIFIER_KINDS.length > 20, rule);
    for (const { column, label } of IDENTIFIER_KINDS) {
        assert.ok(form.includes(`name: "${column}"`), `${rule}: no form field for ${column}`);
        assert.ok(table.includes(`<tr><td>${rowNames[label] ?? label}</td>`), `${rule}: no table row for ${label}`);
    }
});
