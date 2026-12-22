// Guide test for setup/ARCHITECTURE/public-components.md rows 1, 2 and 4.
//
// This file does not test behaviour. It reads the stylesheets and markup as
// text; the "is rejected" tests feed each check a broken copy.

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

const GUIDE = "setup/ARCHITECTURE/public-components.md";
const FIGURES_CSS = "frontend/assets/css/components/figures.css";
const CARDS_CSS = "frontend/assets/css/components/cards.css";
const PLACEMENT = ["figure-align-left", "figure-align-right", "figure-standard",
  "fig-number", "figure-caption", "figure-credit"];

const placementHolds = (css, guide) =>
  PLACEMENT.every((name) => css.includes("." + name) && guide.includes("." + name));

const cardThumbHolds = (css, guide) =>
  css.includes(".card-thumbnail") && css.includes(".card-thumbnail--empty") &&
  guide.includes(".card-thumbnail--empty");

describe(`${GUIDE} rows 1 and 2: figure placement and card thumbnail classes`, () => {
  test("row 1: the placement classes exist in figures.css and the guide", () => {
    const css = read(FIGURES_CSS);
    assert.ok(placementHolds(css, read(GUIDE)),
      msg(FIGURES_CSS, css, ".figure-align-left", `${GUIDE} row 1`));
  });
  test("row 1: a missing placement class is rejected", () => {
    assert.ok(!placementHolds(read(FIGURES_CSS).replaceAll(".figure-align-left", ".figure-float-left"),
      read(GUIDE)));
  });
  test("row 1: no dead placement class remains", () => {
    const css = read(FIGURES_CSS);
    const dead = ["figure-centre", "figure-center", "figure-full-width", "figure-wide"]
      .filter((name) => css.includes("." + name));
    assert.deepEqual(dead, [], `${FIGURES_CSS}:1 holds a dead placement class. Rule: ${GUIDE} row 1.`);
  });
  test("row 2: the card thumbnail and its empty state exist", () => {
    const css = read(CARDS_CSS);
    assert.ok(cardThumbHolds(css, read(GUIDE)),
      msg(CARDS_CSS, css, ".card-thumbnail--empty", `${GUIDE} row 2`));
  });
  test("row 2: a missing empty state is rejected", () => {
    assert.ok(!cardThumbHolds(read(CARDS_CSS).replaceAll(".card-thumbnail--empty", ".card-thumbnail-empty"),
      read(GUIDE)));
  });
});

const QUOTES_CSS = "/assets/css/components/quotes.css";

const pagesUnder = (rel) =>
  fs.readdirSync(path.join(REPO, rel), { recursive: true })
    .filter((name) => name.endsWith(".html"))
    .map((name) => path.posix.join(rel, name));

// A page renders document bodies when a script that it loads calls renderRichText().
const rendersRichText = (html) =>
  [...html.matchAll(/src="\/(assets\/js\/[^"?]+\.js)"/g)]
    .some(([, script]) => read(`frontend/${script}`).includes("renderRichText("));

const quotesLinked = (html) => html.includes(QUOTES_CSS);

describe(`${GUIDE} row 4: quote styles on every rich-text page`, () => {
  const pages = pagesUnder("frontend").filter((page) => rendersRichText(read(page)));

  test("row 4: every page that renders a document body links quotes.css", () => {
    assert.ok(pages.length > 0, "The scan found no page that calls renderRichText.");
    const missing = pages.filter((page) => !quotesLinked(read(page)));
    assert.deepEqual(missing, [], `These pages do not link ${QUOTES_CSS}. Rule: ${GUIDE} row 4.`);
  });
  test("row 4: a page without the link is rejected", () => {
    assert.ok(!quotesLinked(read(pages[0]).replaceAll(QUOTES_CSS, "")));
  });
});

const NAVIGATION_CSS = "frontend/assets/css/layout/navigation.css";
const TOGGLE_CSS = "frontend/assets/css/components/sidebar.css";

// Row 5: main clears the fixed toggle, and both sides read one size token.
const toggleCleared = (navigation, toggle) =>
  /main\s*\{\s*padding-top:\s*calc\([^;]*var\(--sidebar-toggle-size\)/.test(navigation) &&
  /width:\s*var\(--sidebar-toggle-size\)/.test(toggle) &&
  /height:\s*var\(--sidebar-toggle-size\)/.test(toggle);

describe(`${GUIDE} row 5: the menu button covers no page content`, () => {
  test("row 5: main pads its top by the toggle size", () => {
    assert.ok(toggleCleared(read(NAVIGATION_CSS), read(TOGGLE_CSS)),
      `${NAVIGATION_CSS}:1 or ${TOGGLE_CSS}:1 breaks the clearance. Rule: ${GUIDE} row 5.`);
  });
  test("row 5: a main without the clearance is rejected", () => {
    assert.ok(!toggleCleared(read(NAVIGATION_CSS).replaceAll("padding-top: calc", "margin: calc"),
      read(TOGGLE_CSS)));
  });
});
