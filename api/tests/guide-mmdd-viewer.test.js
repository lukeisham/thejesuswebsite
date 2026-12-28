// Guide test for setup/ARCHITECTURE/mmdd-viewer.md (TEST-10).

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

const REPO = path.resolve(__dirname, "..", "..");
const read = (file) => fs.readFileSync(path.join(REPO, file), "utf8");
const jsIn = (dir) => fs.readdirSync(path.join(REPO, dir)).filter((f) => f.endsWith(".js")).map((f) => `${dir}/${f}`);

const GUIDE = "setup/ARCHITECTURE/mmdd-viewer.md";
const DIR = "frontend/assets/js/mmdd/viewer";
const PAGE = "frontend/evidence/mmdd.html";
const FILES = jsIn(DIR);

test("row 1: no drag or wheel listener, and the gesture stylesheet is linked", () => {
  assert.ok(FILES.includes(`${DIR}/mmdd-page.js`), `the scan found no page module in ${DIR}`);
  const breaks = FILES.filter((file) => /["'](wheel|mousedown|mouseup|touchstart|touchmove|touchend|pointerdown|pointermove)["']/.test(read(file)));
  assert.deepEqual(breaks, [], `Row 1: see ${GUIDE}.`);
  assert.match(read(PAGE), /diagram-viewport\.css/, `Row 1: ${PAGE}. See ${GUIDE}.`);
});

test("row 2: only mmdd-data.js imports the API client", () => {
  const callers = FILES.filter((file) => /from "\.\.\/\.\.\/api\.js"/.test(read(file)));
  assert.deepEqual(callers, [`${DIR}/mmdd-data.js`], `Row 2: see ${GUIDE}.`);
});

test("row 3: the page has no copy of its contents", () => {
  assert.doesNotMatch(read(PAGE), /copy-contents/, `Row 3: ${PAGE}. See ${GUIDE}.`);
});
