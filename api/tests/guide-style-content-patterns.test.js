// Guide test for setup/STYLE_GUIDE/content-patterns.md §9.15 (manuscript entry variant).
//
// This file does not test behaviour. It reads source files as text and fails
// when code breaks a rule that the style guide states. The "is rejected"
// tests feed each check a broken copy.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

const REPO = path.resolve(__dirname, "..", "..");
const GUIDE = "setup/STYLE_GUIDE/content-patterns.md";
const SCRIPT = "frontend/assets/js/manuscripts.js";
const CSS = "frontend/assets/css/pages/resources.css";

const readMs = (rel) => {
  const full = path.join(REPO, rel);
  return fs.existsSync(full) ? fs.readFileSync(full, "utf8") : "";
};
const lineMs = (text, needle) => {
  const at = text.indexOf(needle);
  return at === -1 ? "not found" : text.slice(0, at).split("\n").length;
};
const msgMs = (file, text, needle) =>
  `${file}:${lineMs(text, needle)} lacks "${needle}". Rule: ${GUIDE} §9.15 manuscript entry variant.`;

/** The manuscript variant text, so only its named classes are checked. */
const section915 = (guide) => guide.split("**Manuscript entry variant**")[1]?.split("### §9.16")[0] ?? "";

/** Class names the variant names in backticks, such as `.resource-item`. */
const namedClasses = (guide) =>
  [...new Set([...section915(guide).matchAll(/`\.([a-z][a-z0-9-]*)`/g)].map((m) => m[1]))];

const entryHolds = (guide, js, css) =>
  namedClasses(guide).length > 0 &&
  namedClasses(guide).every((name) => js.includes(name) || css.includes(`.${name}`)) &&
  js.includes("manuscript-") &&
  js.includes('target="_blank"') &&
  js.includes("noopener noreferrer") &&
  css.includes(":target") &&
  css.includes("scroll-margin-top") &&
  css.includes("var(--border)");

describe(`${GUIDE} §9.15: manuscript entry variant`, () => {
  test("the named classes, anchor id, external links and :target highlight hold", () => {
    const guide = readMs(GUIDE);
    const js = readMs(SCRIPT);
    const css = readMs(CSS);
    assert.ok(namedClasses(guide).length > 0, msgMs(GUIDE, guide, "Manuscript entry variant"));
    assert.ok(entryHolds(guide, js, css), msgMs(SCRIPT, js, "manuscript-"));
    assert.ok(css.includes(":target"), msgMs(CSS, css, ":target"));
  });

  test("a missing anchor id, link rel or :target rule is rejected", () => {
    const guide = readMs(GUIDE);
    const js = readMs(SCRIPT);
    const css = readMs(CSS);
    assert.ok(!entryHolds(guide, js.replaceAll("manuscript-", "entry-"), css));
    assert.ok(!entryHolds(guide, js.replaceAll("noopener noreferrer", ""), css));
    assert.ok(!entryHolds(guide, js, css.replaceAll(":target", ":focus")));
  });
});
