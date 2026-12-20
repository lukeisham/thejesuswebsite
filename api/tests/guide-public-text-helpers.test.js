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

// ── Manuscripts (plan §2.9) ──────────────────────────────────────────────────
const fsMs = require("fs");
const pathMs = require("path");
const readMs = (rel) => {
  const full = pathMs.resolve(__dirname, "..", "..", rel);
  return fsMs.existsSync(full) ? fsMs.readFileSync(full, "utf8") : "";
};
const lineMs = (text, needle) => {
  const at = text.indexOf(needle);
  return at === -1 ? "not found" : text.slice(0, at).split("\n").length;
};
const msgMs = (rule, file, text, needle) =>
  `${file}:${lineMs(text, needle)} lacks "${needle}". Rule: ${GUIDE}, ${rule}.`;

const MS_MARKERS = "frontend/assets/js/utils/content-markers.js";
const manuscriptBadge = (text) =>
  text.includes("/resources/manuscripts.html#manuscript-") &&
  text.includes("manuscript_title") &&
  text.includes("manuscript_number") &&
  text.includes("published_draft");

describe(`${GUIDE} row 2: manuscript badge`, () => {
  test("content-markers.js links a manuscript badge to its entry anchor", () => {
    const text = readMs(MS_MARKERS);
    assert.ok(manuscriptBadge(text), msgMs("row 2", MS_MARKERS, text, "/resources/manuscripts.html#manuscript-"));
  });
  test("a badge with no entry anchor is rejected", () => {
    assert.ok(!manuscriptBadge(readMs(MS_MARKERS).replaceAll("/resources/manuscripts.html#manuscript-", "/elsewhere#")));
  });
});
