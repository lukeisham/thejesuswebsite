// Guide test for setup/ARCHITECTURE/public-page-shell.md ("Cross-module behaviour", row 1).
//
// This file does not test behaviour. It reads source files as text and fails
// when code breaks a rule that the guide states. Each check is a pure function
// of the file texts, so the "each scan can fail" block can feed it a broken copy.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

const REPO = path.resolve(__dirname, "..", "..");
const GUIDE = "setup/ARCHITECTURE/public-page-shell.md";
const STAMP_SCRIPT = "api/scripts/stamp-about-dates.js";
// about.js reads the dates through api.js; the fetch URL lives there.
const DATES_FETCHER = "frontend/assets/js/api.js";
const DATES_NAME = "about-dates.json";

function read(relPath) {
  return fs.readFileSync(path.join(REPO, relPath), "utf8");
}

/** Row 1: the stamp script writes the file that the dates fetcher requests, under the same name. */
function rowOneHolds(stampText, fetcherText) {
  const writesDates = stampText.includes(DATES_NAME) && /"frontend",\s*"assets",\s*"data"/.test(stampText);
  const fetchesDates = fetcherText.includes(`/assets/data/${DATES_NAME}`);
  return writesDates && fetchesDates;
}

describe(`${GUIDE} cross-module behaviour: the about dates file has one name`, () => {
  test("row 1: stamp-about-dates.js writes the file that api.js fetches", () => {
    const stampText = read(STAMP_SCRIPT);
    const fetcherText = read(DATES_FETCHER);
    assert.ok(
      stampText.includes(DATES_NAME),
      `${GUIDE} row 1: ${STAMP_SCRIPT} does not name ${DATES_NAME}.`,
    );
    assert.ok(
      /"frontend",\s*"assets",\s*"data"/.test(stampText),
      `${GUIDE} row 1: ${STAMP_SCRIPT} does not write under frontend/assets/data/.`,
    );
    assert.ok(
      fetcherText.includes(`/assets/data/${DATES_NAME}`),
      `${GUIDE} row 1: ${DATES_FETCHER} does not fetch /assets/data/${DATES_NAME}. The About page would lose its dates.`,
    );
  });
});

describe(`${GUIDE} each scan can fail`, () => {
  test("row 1: a stamp script with another file name is rejected", () => {
    const stampText = read(STAMP_SCRIPT);
    const fetcherText = read(DATES_FETCHER);
    assert.ok(rowOneHolds(stampText, fetcherText));
    const renamed = stampText.split(DATES_NAME).join("about-dates-renamed.json");
    assert.ok(!rowOneHolds(renamed, fetcherText), "The check accepted a stamp script that writes another file name.");
  });
});
