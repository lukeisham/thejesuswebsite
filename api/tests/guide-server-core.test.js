// Guide test for setup/ARCHITECTURE/server-core.md.
//
// This file does not test behaviour. It reads source files as text and fails
// when code breaks a rule that the guide states. Each failure message names
// the rule, the file, and the guide. Each exception has a one-line reason.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const ERRORS = require("../lib/error-codes");

const REPO = path.resolve(__dirname, "..", "..");
const GUIDE = "setup/ARCHITECTURE/server-core.md";
const PAGES_DIR = path.join(REPO, "frontend", "assets", "js");

function read(relPath) {
  return fs.readFileSync(path.join(REPO, relPath), "utf8");
}

// ── Row 1: detail pages compare against E-PERSIST-004 ─────────────────────────

const NOT_FOUND_CODE = "E-PERSIST-004";
const NOT_FOUND_COMPARE = `error.code === "${NOT_FOUND_CODE}"`;

// The detail-page scripts that the guide names, and the routes that serve
// each one.
const DETAIL_PAGES = {
  "evidence-detail.js": ["evidence.js"],
  "essay-detail.js": ["essays.js"],
  "blog-detail.js": ["blog-posts.js"],
  "response-detail.js": ["responses.js"],
  "historiography-detail.js": ["historiography.js"],
  "challenge-detail.js": ["academic-challenges.js", "popular-challenges.js"],
  "news-detail.js": ["news-articles.js"],
};

// Detail pages that do not compare the not-found code, with the reason.
const DETAIL_PAGE_EXCEPTIONS = {};

describe(`${GUIDE} row 1: not-found code ${NOT_FOUND_CODE}`, () => {
  test(`error-codes.js defines SQL_RECORD_NOT_FOUND as ${NOT_FOUND_CODE}`, () => {
    assert.equal(
      ERRORS.SQL_RECORD_NOT_FOUND?.code,
      NOT_FOUND_CODE,
      `api/lib/error-codes.js changed SQL_RECORD_NOT_FOUND. ` +
        `Update every detail-page script that compares "${NOT_FOUND_CODE}". ` +
        `Rule: ${GUIDE}, row 1.`
    );
  });

  for (const [page, routes] of Object.entries(DETAIL_PAGES)) {
    test(`frontend/assets/js/${page} compares ${NOT_FOUND_CODE}`, () => {
      const text = read(`frontend/assets/js/${page}`);
      assert.ok(
        text.includes(NOT_FOUND_COMPARE),
        `frontend/assets/js/${page} no longer contains ${NOT_FOUND_COMPARE}. ` +
          `A missing slug will show a load-failure toast instead of "not found". ` +
          `Rule: ${GUIDE}, row 1.`
      );
    });

    for (const route of routes) {
      test(`api/routes/${route} returns SQL_RECORD_NOT_FOUND for ${page}`, () => {
        const text = read(`api/routes/${route}`);
        assert.ok(
          text.includes("ERRORS.SQL_RECORD_NOT_FOUND"),
          `api/routes/${route} does not send ERRORS.SQL_RECORD_NOT_FOUND, ` +
            `but frontend/assets/js/${page} expects ${NOT_FOUND_CODE} for a missing slug. ` +
            `Rule: ${GUIDE}, row 1.`
        );
      });
    }
  }

  test("every detail page is in the guide's list or has an exception", () => {
    const pages = fs.readdirSync(PAGES_DIR).filter((f) => f.endsWith("-detail.js"));
    const unlisted = pages.filter(
      (f) => !DETAIL_PAGES[f] && !DETAIL_PAGE_EXCEPTIONS[f]
    );
    assert.deepEqual(
      unlisted,
      [],
      `New detail page(s) ${unlisted.join(", ")} found. Make each compare ${NOT_FOUND_COMPARE}, ` +
        `then add it to DETAIL_PAGES here and to the list in ${GUIDE}.`
    );
  });
});
