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
  "admin/collections/index.html": /getElementById\('edit-col-desc'\)\.value\.trim\(\) \|\| null/,
  "admin/resources/index.html": /r\.resource_url \|\| null/,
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
