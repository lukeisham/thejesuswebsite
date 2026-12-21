// Guide test for setup/STYLE_GUIDE/content_shortcodes.md §14.1.1 (figure node).
//
// This file does not test behaviour. It reads the style guide and the two
// shortcode parsers as text; the "is rejected" tests feed each check a
// broken copy.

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
const PUBLIC_PARSER = "frontend/assets/js/utils/figure-shortcodes.js";
const ADMIN_PARSER = "admin/assets/js/admin-figure-shortcodes.js";
const FIELDS = ["pictureId", "src", "caption", "alt", "credit", "align", "size"];
const ATTRS = ["src", "caption", "alt", "credit", "align", "size"];

const contractHolds = (guide) =>
  FIELDS.every((field) => guide.includes("`" + field + "`")) &&
  guide.includes("fixed order");

const grammarOrderHolds = (parser) => {
  const at = ATTRS.map((attr) => parser.search(new RegExp("(?<![-\\w])" + attr + "=")));
  return at.every((index) => index > -1) &&
    at.every((index, i) => i === 0 || at[i - 1] < index);
};

describe(`${GUIDE} §14.1.1: figure-node field contract`, () => {
  test("the guide states every contract field", () => {
    const guide = read(GUIDE);
    assert.ok(contractHolds(guide), msg(GUIDE, guide, "pictureId", `${GUIDE} §14.1.1`));
  });
  test("a contract missing a field is rejected", () => {
    assert.ok(!contractHolds(read(GUIDE).replaceAll("`credit`", "credit")));
  });
  for (const parser of [PUBLIC_PARSER, ADMIN_PARSER]) {
    test(`${parser} holds the grammar attribute order`, () => {
      const text = read(parser);
      assert.ok(grammarOrderHolds(text), msg(parser, text, "alt=",  `${GUIDE} §14.1.1`));
    });
    test(`${parser} without the alt attribute is rejected`, () => {
      assert.ok(!grammarOrderHolds(read(parser).replaceAll("alt=", "data-alt=")));
    });
  }
});
