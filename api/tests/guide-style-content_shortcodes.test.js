// Guide test for setup/STYLE_GUIDE/content_shortcodes.md §14.1.1 (figure node).
//
// This file does not test behaviour. It reads the style guide, the API
// validator, the editor and the public renderer as text; the "is rejected"
// tests feed each check a broken copy.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

const REPO = path.resolve(__dirname, "..", "..");
const read = (rel) => fs.readFileSync(path.join(REPO, rel), "utf8");
const lineOf = (text, needle) => {
  const at = text.indexOf(needle);
  return at === -1 ? "not found" : text.slice(0, at).split("\n").length;
};
const msg = (file, text, needle, rule) =>
  `${file}:${lineOf(text, needle)} lacks "${needle}". Rule: ${rule}.`;

const GUIDE = "setup/STYLE_GUIDE/content_shortcodes.md";
const VALIDATOR = "api/lib/rich-text-document.js";
const EDITOR = "admin/assets/js/admin-rich-text-editor.js";
const RENDERER = "frontend/assets/js/utils/rich-text.js";
const FIELDS = ["pictureId", "src", "caption", "alt", "credit", "align", "size"];

const contractHolds = (guide) =>
  FIELDS.every((field) => guide.includes("`" + field + "`")) &&
  guide.includes("exactly the shared picture contract fields");

const fieldsNamed = (text, fields = FIELDS) =>
  fields.every((field) => new RegExp("(?<![-\\w])" + field + "(?![\\w])").test(text));
// The renderer reads every field except pictureId, which only the editor
// and validator carry.
const FILE_FIELDS = {
  [VALIDATOR]: FIELDS,
  [EDITOR]: FIELDS,
  [RENDERER]: FIELDS.filter((field) => field !== "pictureId"),
};

describe(`${GUIDE} §14.1.1: figure-node field contract`, () => {
  test("the guide states every contract field", () => {
    const guide = read(GUIDE);
    assert.ok(contractHolds(guide), msg(GUIDE, guide, "pictureId", `${GUIDE} §14.1.1`));
  });
  test("a contract missing a field is rejected", () => {
    assert.ok(!contractHolds(read(GUIDE).replaceAll("`credit`", "credit")));
  });
  for (const file of [VALIDATOR, EDITOR, RENDERER]) {
    test(`${file} names every contract field`, () => {
      const text = read(file);
      assert.ok(fieldsNamed(text, FILE_FIELDS[file]), msg(file, text, "credit", `${GUIDE} §14.1.1`));
    });
    test(`${file} without the credit field is rejected`, () => {
      assert.ok(!fieldsNamed(read(file).replaceAll("credit", "attribution"), FILE_FIELDS[file]));
    });
  }
});
