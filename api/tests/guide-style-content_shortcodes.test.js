// Guide test for setup/STYLE_GUIDE/content_shortcodes.md §14.1.1 (rich text content).
//
// This file does not test behaviour. It reads the style guide, the API
// validator, the editor and the public renderers as text; the "is rejected"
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

// §14.2.2: the body fields whose public page has no notes list. The guide
// names them, and the validator's set of footnote-free fields must match.
const NO_FOOTNOTE_FIELDS = ["challenge_summary"];
const footnoteFreeFields = (text) => {
  const set = text.match(/FOOTNOTE_FREE_FIELDS = new Set\(\[([\s\S]*?)\]\)/);
  return set ? [...set[1].matchAll(/"([a-z_]+)"/g)].map((m) => m[1]).sort() : [];
};

describe(`${GUIDE} §14.2.2: footnote-free body fields`, () => {
  test("the validator refuses footnotes in exactly the fields the guide names", () => {
    const fields = footnoteFreeFields(read(VALIDATOR));
    assert.ok(fields.length > 0, msg(VALIDATOR, "", "FOOTNOTE_FREE_FIELDS", `${GUIDE} §14.2.2`));
    assert.deepEqual(fields, [...NO_FOOTNOTE_FIELDS].sort());
    const guide = read(GUIDE);
    for (const field of NO_FOOTNOTE_FIELDS) {
      assert.ok(guide.includes("`" + field + "`"), msg(GUIDE, guide, field, `${GUIDE} §14.2.2`));
    }
  });
  test("a validator set missing a guide field is rejected", () => {
    const broken = read(VALIDATOR).replace('"challenge_summary"', "");
    assert.notDeepEqual(footnoteFreeFields(broken), [...NO_FOOTNOTE_FIELDS].sort());
  });
});

// §14.2.3: the two public pages that draw a manuscript badge. Each links to
// the entry anchor on the manuscripts page, or the badge leads nowhere.
const BADGE_RENDERERS = [RENDERER, "frontend/assets/js/evidence-detail.js"];
const ANCHOR = "/resources/manuscripts.html#manuscript-";

/** §14.2.3 states the rule, and one renderer carries the anchor and both names. */
const badgeHolds = (guide, renderer) =>
  guide.includes("manuscript_title") &&
  guide.includes(ANCHOR) &&
  (renderer.includes(ANCHOR) || renderer.includes("manuscriptEntryHref"));

describe(`${GUIDE} §14.2.3: manuscript badge`, () => {
  for (const file of BADGE_RENDERERS) {
    test(`${file} links a manuscript badge to its entry anchor`, () => {
      const guide = read(GUIDE);
      const renderer = read(file);
      assert.ok(badgeHolds(guide, renderer), msg(file, renderer, ANCHOR, `${GUIDE} §14.2.3`));
    });

    test(`${file} without the entry anchor is rejected`, () => {
      assert.ok(!badgeHolds(read(GUIDE), read(file).replaceAll(ANCHOR, "/elsewhere#").replaceAll("manuscriptEntryHref", "entryHref")));
    });
  }
});
