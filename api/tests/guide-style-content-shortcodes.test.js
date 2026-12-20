// Guide test for setup/STYLE_GUIDE/content_shortcodes.md §14.2.3 (manuscript badge).
//
// This file does not test behaviour. It reads source files as text and fails
// when code breaks a rule that the style guide states. The "is rejected"
// tests feed each check a broken copy.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

const REPO = path.resolve(__dirname, "..", "..");
const GUIDE = "setup/STYLE_GUIDE/content_shortcodes.md";
const RENDERERS = [
  "frontend/assets/js/utils/content-markers.js",
  "frontend/assets/js/evidence-detail.js",
];
const ANCHOR = "/resources/manuscripts.html#manuscript-";

const readMs = (rel) => {
  const full = path.join(REPO, rel);
  return fs.existsSync(full) ? fs.readFileSync(full, "utf8") : "";
};
const lineMs = (text, needle) => {
  const at = text.indexOf(needle);
  return at === -1 ? "not found" : text.slice(0, at).split("\n").length;
};
const msgMs = (file, text, needle) =>
  `${file}:${lineMs(text, needle)} lacks "${needle}". Rule: ${GUIDE} §14.2.3.`;

/** §14.2.3 states the rule, and one renderer carries the anchor and both names. */
const badgeHolds = (guide, renderer) =>
  guide.includes("manuscript_title") &&
  guide.includes(ANCHOR) &&
  (renderer.includes(ANCHOR) || renderer.includes("manuscriptEntryHref"));

describe(`${GUIDE} §14.2.3: manuscript badge`, () => {
  for (const file of RENDERERS) {
    test(`${file} links a manuscript badge to its entry anchor`, () => {
      const guide = readMs(GUIDE);
      const renderer = readMs(file);
      assert.ok(badgeHolds(guide, renderer), msgMs(file, renderer, ANCHOR));
    });

    test(`${file} without the entry anchor is rejected`, () => {
      assert.ok(!badgeHolds(readMs(GUIDE), readMs(file).replaceAll(ANCHOR, "/elsewhere#").replaceAll("manuscriptEntryHref", "entryHref")));
    });
  }
});
