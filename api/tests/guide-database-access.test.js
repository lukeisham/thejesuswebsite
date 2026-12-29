// Guide test for setup/ARCHITECTURE/database-access.md ("Cross-module behaviour", row 3).
//
// This file does not test behaviour. It reads the admin save code as text and
// fails when a save of an existing record can omit an emptied field. Each check
// is a pure function of file text, so the "scan can fail" tests can feed it a
// broken copy.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

const REPO = path.resolve(__dirname, "..", "..");
const GUIDE = "setup/ARCHITECTURE/database-access.md";

function read(relPath) {
  return fs.readFileSync(path.join(REPO, relPath), "utf8");
}

const editPages = fs
  .readdirSync(path.join(REPO, "admin"), { recursive: true })
  .filter((f) => f.endsWith("edit-[id].html"))
  .map((f) => path.posix.join("admin", f.split(path.sep).join("/")));

// The editors that save from a page which also creates records, so a ban on
// `|| undefined` would hit the create payload. Each is held to the text that
// sends null for one emptied field instead.
const NULL_SENDERS = {
  "admin/news/index.html": /getElementById\('modal-url'\)\.value\.trim\(\) \|\| null/,
  "admin/assets/js/admin-collection-editor.js": /description\.isEmpty\(\) \? null : description\.getValue\(\)/,
  "admin/assets/js/admin-resources-topic.js": /r\.resource_url \|\| null/,
  "admin/assets/js/admin-mla-sources.js": /existingSource \? null : undefined/,
};

const ID_PARSER = "admin/assets/js/admin-editor-utils.js";
const BLANK_GIVES_EMPTY_LIST = /if \(!str \|\| !str\.trim\(\)\) return \[\];/;

/** The line numbers where an empty value becomes `undefined`. */
const omittedLines = (text) =>
  text.split("\n").flatMap((line, i) => (/\|\|\s*undefined\b/.test(line) ? [i + 1] : []));

describe(`${GUIDE} row 3: an emptied field is sent as null`, () => {
  test("the scan finds the edit pages", () => {
    assert.ok(editPages.length >= 7, `Expected the record edit pages, found ${editPages.length}.`);
  });

  test("no edit page turns an empty value into undefined", () => {
    const offenders = editPages.flatMap((page) => omittedLines(read(page)).map((n) => `${page}:${n}`));
    assert.deepEqual(offenders, [], `${GUIDE} row 3: send null, or the stored value stays.`);
  });

  test("each editor with a shared create page still sends null", () => {
    const offenders = Object.entries(NULL_SENDERS)
      .filter(([file, pattern]) => !pattern.test(read(file)))
      .map(([file]) => file);
    assert.deepEqual(offenders, [], `${GUIDE} row 3: these editors no longer send null.`);
  });

  test("a blank linked-ID field is sent as an empty list", () => {
    assert.match(read(ID_PARSER), BLANK_GIVES_EMPTY_LIST, `${GUIDE} row 3: send [], or the old links stay.`);
  });

  test("a parser that omits a blank list is reported", () => {
    const broken = read(ID_PARSER).replace("return [];", "return undefined;");
    assert.ok(!BLANK_GIVES_EMPTY_LIST.test(broken));
  });

  test("an omitted value is reported", () => {
    assert.deepEqual(omittedLines("a\nblog_content: input.value.trim() || undefined,"), [2]);
  });

  test("a lost null is reported", () => {
    const file = "admin/news/index.html";
    const broken = read(file).replace("value.trim() || null", "value.trim()");
    assert.ok(!NULL_SENDERS[file].test(broken));
  });
});

// ── Pictures guide rows ─────────────────────────────────────────
{
  const fsPic = require("fs");
  const pathPic = require("path");
  const rootPic = pathPic.resolve(__dirname, "..", "..");
  const GUIDE_PIC = "setup/ARCHITECTURE/database-access.md";
  const FILES_PIC = {"model": "api/models/picture.model.js", "guide": "setup/ARCHITECTURE/database-access.md"};
  const readPic = (rel) => fsPic.readFileSync(pathPic.join(rootPic, rel), "utf8");
  const textsPic = () => Object.fromEntries(
    Object.entries(FILES_PIC).map(([key, rel]) => [key, readPic(rel)]));
  const holdsPic = (t) => (t.model.includes("pickWritable") && t.model.includes("paginate") &&
    t.model.includes("cachedStatement") && t.guide.includes("Pictures is a user of the shared model helpers"));
  describe(`${GUIDE_PIC} row 4: Pictures named as a user of the shared model helpers`, () => {
    test("the scan finds the named files and the rule holds", () => {
      const t = textsPic();
      for (const [key, rel] of Object.entries(FILES_PIC)) {
        assert.ok(t[key].length > 0, `${rel}:1 is empty. Rule: ${GUIDE_PIC}, row 4: Pictures named as a user of the shared model helpers.`);
      }
      assert.ok(holdsPic(t),
        `${Object.values(FILES_PIC)[0]}:1 breaks the rule. Rule: ${GUIDE_PIC}, row 4: Pictures named as a user of the shared model helpers.`);
    });
    test("a broken copy is rejected", () => {
      const t = textsPic();
      for (const [key, from, to] of [["model", "cachedStatement", "prepareStatement"]]) {
        assert.ok(t[key].includes(from),
          `${FILES_PIC[key]}:1 lacks "${from}", so the fail-proof cannot run. Rule: ${GUIDE_PIC}, row 4: Pictures named as a user of the shared model helpers.`);
        assert.ok(!holdsPic({ ...t, [key]: t[key].replaceAll(from, to) }),
          `The check accepted a broken ${FILES_PIC[key]}. Rule: ${GUIDE_PIC}, row 4: Pictures named as a user of the shared model helpers.`);
      }
    });
  });
}

// ── Row 5: bounded public lists ─────────────────────────────────

const MODELS_DIR = "api/models";

/** The public list reads of a model that call paginate() themselves, which has no cap on a bare call. */
function unboundedLists(text) {
  return [...text.matchAll(/\n( *)function (getAllPublished|getByListKey)\([\s\S]*?\n\1}/g)]
    .filter(([body]) => /\bpaginate\(/.test(body) || !/\b(pagedOrBoundedList|paginateRecordRows)\(/.test(body))
    .map(([, , name]) => name);
}

describe(`${GUIDE} row 5: a public list without a page is capped`, () => {
  const models = require("fs")
    .readdirSync(require("path").resolve(__dirname, "..", "models"))
    .filter((name) => name.endsWith(".model.js"))
    .map((name) => `${MODELS_DIR}/${name}`);

  test("every public list read returns through the shared cap", () => {
    const withList = models.filter((file) => /function (getAllPublished|getByListKey)\(/.test(read(file)));
    assert.ok(withList.length >= 10, "The scan found too few public lists.");
    const broken = withList.flatMap((file) => unboundedLists(read(file)).map((name) => `${file}: ${name}`));
    assert.deepEqual(broken, [], `${GUIDE} row 5: return through pagedOrBoundedList().`);
  });

  test("an unbounded list is reported", () => {
    const broken = read(`${MODELS_DIR}/essay.model.js`).replace("= pagedOrBoundedList(", "= paginate(");
    assert.deepEqual(unboundedLists(broken), ["getAllPublished"]);
  });
});
