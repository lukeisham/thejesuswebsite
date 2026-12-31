// Checks of the rows of setup/ARCHITECTURE/event-globe.md section 4 (TEST-10).

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const { pathToFileURL } = require("url");
const { crossesItself } = require("../scripts/build-globe-land");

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

test("row 3: no committed ring crosses itself", async () => {
  const { LAND, LAKES } = await import(pathToFileURL(path.join(ROOT, "frontend/assets/js/globe/land.js")));
  assert.ok(LAND.length > 100);
  assert.deepEqual([...LAND, ...LAKES].filter(crossesItself).map((ring) => ring[0]), [], `land.js. Rule: ${GUIDE}, row 3.`);
});

test("row 4: the globe takes the wheel from the page, as pan-zoom.js does", () => {
  for (const file of ["frontend/assets/js/globe/globe-view.js", "frontend/assets/js/diagram-gestures/pan-zoom.js"]) {
    assert.match(read(file), /addEventListener\("wheel",[\s\S]*?\{ passive: false \}/, `${file}. Rule: ${GUIDE}, row 4.`);
  }
});
