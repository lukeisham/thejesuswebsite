// Guide test for setup/ARCHITECTURE/resource-records.md ("Cross-module behaviour", rows 1 to 3).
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
const identifiersScript = read("admin/assets/js/admin-identifiers.js");
const safeUrl = read("frontend/assets/js/utils/safe-url.js");
const junctions = read("api/models/relations/junctions.js");
const identifiersModel = read("api/models/identifiers.model.js");

const found = (text, pattern) => [...text.matchAll(pattern)].map((m) => m[1]);
const block = (text, pattern) => text.match(pattern)?.[1] ?? "";
const same = (a, b) => a.length > 0 && [...a].sort().join() === [...b].sort().join();

// ── Row 1 ────────────────────────────────────────────────────────────────────

const checkKeys = found(block(schema, /list_key IN \(([\s\S]*?)\)/), /'([\w-]+)'/g);
const arrayKeys = (text) => found(block(text, /const VALID_LIST_KEYS = \[([\s\S]*?)\];/), /"([\w-]+)"/g);
const labelKeys = (text) => found(block(text, /const CATEGORY_LABELS = \{([\s\S]*?)\};/), /"([\w-]+)":/g);

const keySources = { topic, pen, indexPage };
const keysAgree = ({ topic: t, pen: p, indexPage: i }) =>
  [arrayKeys(t), labelKeys(t), labelKeys(p), arrayKeys(i)].every((list) => same(list, checkKeys));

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

const protocols = (text) => [...new Set(found(text, /["'](\w+:)["']/g))];
const adminCheck = (text) => block(text, /function isHttpUrl\([\s\S]*?\{([\s\S]*?)\n}\n/);
const linksAgree = (script, helper) => same(protocols(adminCheck(script)), protocols(helper));

describe(`${GUIDE} row 2: link protocols`, () => {
  test("the admin check allows what the public helper allows", () => {
    assert.ok(linksAgree(identifiersScript, safeUrl), `The protocols differ. Rule: ${GUIDE}, row 2.`);
  });

  test("an extra protocol is rejected", () => {
    const wider = identifiersScript.replace('protocol === "https:"', 'protocol === "https:" || protocol === "ftp:"');
    assert.ok(!linksAgree(wider, safeUrl));
  });
});

// ── Row 3 ────────────────────────────────────────────────────────────────────

const columnList = (text, name) =>
  block(text, new RegExp(`const ${name} = ["']([^"']+)["']`)).replace(/\bi\./g, "").split(", ");

const columnsAgree = (joined, listed) =>
  same(columnList(joined, "IDENTIFIER_COLUMNS"), columnList(listed, "ALL_COLUMNS"));

describe(`${GUIDE} row 3: identifier columns`, () => {
  test("the linked read and the listed read name the same columns", () => {
    assert.ok(columnsAgree(junctions, identifiersModel), `The identifier columns differ. Rule: ${GUIDE}, row 3.`);
  });

  test("a missing column is rejected", () => {
    assert.ok(!columnsAgree(junctions.replace("i.isbn_book_title, ", ""), identifiersModel));
  });
});
