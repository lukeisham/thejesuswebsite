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
const ABOUT_JS = "frontend/assets/js/about.js";
const DATES_NAME = "about-dates.json";

function read(relPath) {
  return fs.readFileSync(path.join(REPO, relPath), "utf8");
}

/** Row 1: the stamp script writes the file that about.js fetches, under the same name. */
function rowOneHolds(stampText, aboutText) {
  const writesDates = stampText.includes(DATES_NAME) && /"frontend",\s*"assets",\s*"data"/.test(stampText);
  const fetchesDates = aboutText.includes(`/assets/data/${DATES_NAME}`);
  return writesDates && fetchesDates;
}

describe(`${GUIDE} cross-module behaviour: the about dates file has one name`, () => {
  test("row 1: stamp-about-dates.js writes the file that about.js fetches", () => {
    const stampText = read(STAMP_SCRIPT);
    const aboutText = read(ABOUT_JS);
    assert.ok(
      stampText.includes(DATES_NAME),
      `${GUIDE} row 1: ${STAMP_SCRIPT} does not name ${DATES_NAME}.`,
    );
    assert.ok(
      /"frontend",\s*"assets",\s*"data"/.test(stampText),
      `${GUIDE} row 1: ${STAMP_SCRIPT} does not write under frontend/assets/data/.`,
    );
    assert.ok(
      aboutText.includes(`/assets/data/${DATES_NAME}`),
      `${GUIDE} row 1: ${ABOUT_JS} does not fetch /assets/data/${DATES_NAME}. The About page would lose its dates.`,
    );
  });
});

describe(`${GUIDE} each scan can fail`, () => {
  test("row 1: a stamp script with another file name is rejected", () => {
    const stampText = read(STAMP_SCRIPT);
    const aboutText = read(ABOUT_JS);
    assert.ok(rowOneHolds(stampText, aboutText));
    const renamed = stampText.split(DATES_NAME).join("about-dates-renamed.json");
    assert.ok(!rowOneHolds(renamed, aboutText), "The check accepted a stamp script that writes another file name.");
  });
});
