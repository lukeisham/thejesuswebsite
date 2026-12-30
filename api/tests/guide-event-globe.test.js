// Text checks for the rows of setup/ARCHITECTURE/event-globe.md section 4 (TEST-10).

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..", "..");
const GUIDE = "setup/ARCHITECTURE/event-globe.md";
const PAGE = "frontend/assets/js/record-detail.js";
const TEMPLATE = "frontend/resources/world-events/[slug].html";
const read = (file) => fs.readFileSync(path.join(ROOT, file), "utf8");

// The line of each static import of the globe folder.
const staticImports = (source) =>
  source.split("\n").flatMap((line, i) => (/\bfrom\s+["'][^"']*globe\//.test(line) ? [i + 1] : []));

test("row 1: the record page loads the globe on demand only", () => {
  const source = read(PAGE);
  assert.match(source, /import\("\.\/globe\/globe-view\.js"\)/, `${PAGE}. Rule: ${GUIDE}, row 1.`);
  assert.deepEqual(staticImports(source), [], `${PAGE}: static import of the globe. Rule: ${GUIDE}, row 1.`);
});

test("row 1: a static import is reported", () => {
  assert.deepEqual(staticImports('import { mountGlobe } from "./globe/globe-view.js";'), [1]);
});

test("row 2: the holder has the class that the linked stylesheet styles", () => {
  assert.match(read(PAGE), /className: "globe"/, `${PAGE}. Rule: ${GUIDE}, row 2.`);
  assert.match(read("frontend/assets/css/components/globe.css"), /^\.globe \{/m, `globe.css. Rule: ${GUIDE}, row 2.`);
  assert.match(read(TEMPLATE), /href="\/assets\/css\/components\/globe\.css"/, `${TEMPLATE}. Rule: ${GUIDE}, row 2.`);
});
