// Guide test for setup/ARCHITECTURE/public-text-helpers.md.
//
// This file does not test behaviour. It reads source files as text and fails
// when code breaks a rule that the guide or a file comment states.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const REPO = path.resolve(__dirname, "..", "..");
const GUIDE = "setup/ARCHITECTURE/public-text-helpers.md";

function read(relPath) {
  return fs.readFileSync(path.join(REPO, relPath), "utf8");
}

const DETAIL_PAGES = [
  "frontend/assets/js/essay-detail.js",
  "frontend/assets/js/response-detail.js",
  "frontend/assets/js/historiography-detail.js",
];

describe(`${GUIDE} row 1: every marker list names fn`, () => {
  const patterns = {
    "frontend/assets/js/utils/content-markers.js": "(mla|id|fn)",
    "frontend/assets/js/utils/markdown.js": "(?:mla|id|fn)",
    "frontend/assets/js/utils/excerpt.js": "(?:mla|id|fn)",
  };

  for (const [file, expected] of Object.entries(patterns)) {
    test(`${file} lists fn in its marker pattern`, () => {
      assert.ok(
        read(file).includes(expected),
        `Row 1 of ${GUIDE}: ${file} must contain the marker pattern "${expected}". ` +
          `A marker type missing here is escaped or left in excerpts.`,
      );
    });
  }
});

describe("footnotes.js: ids and return links", () => {
  test("content-markers.js creates fnref ids", () => {
    assert.ok(
      read("frontend/assets/js/utils/content-markers.js").includes("fnref-"),
      `footnotes.js: content-markers.js must write id="fnref-N" on the first marker.`,
    );
  });

  test("footnotes.js links to fnref ids", () => {
    assert.ok(
      read("frontend/assets/js/utils/footnotes.js").includes("#fnref-"),
      `footnotes.js: footnotes.js must link back to #fnref-N.`,
    );
  });

  for (const page of DETAIL_PAGES) {
    test(`${page} builds its footnote list with footnoteListHTML`, () => {
      const text = read(page);
      assert.ok(
        text.includes('from "./utils/footnotes.js"') && text.includes("footnoteListHTML("),
        `footnotes.js: ${page} must import footnoteListHTML from utils/footnotes.js and call it.`,
      );
    });
  }
});
