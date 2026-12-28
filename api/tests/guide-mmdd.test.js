// Guide test for setup/ARCHITECTURE/mmdd.md (TEST-10). It reads the source files
// as text and fails when another file reaches the MMDD tables, when a route loses
// its gate, or when the copies of a value drift apart.

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");

const REPO = path.resolve(__dirname, "..", "..");
const GUIDE = "setup/ARCHITECTURE/mmdd.md";
const MODEL = "api/models/mmdd.model.js";
const ROUTE = "api/routes/mmdd.js";
const CARD = "admin/assets/js/admin-mmdd-field.js";
const SCHEMA = "database/schema.sql";

const read = (file) => fs.readFileSync(path.join(REPO, file), "utf8");
const match = (file, pattern) => {
  const found = read(file).match(pattern);
  assert.ok(found, `Row 2: ${file} no longer holds ${pattern}. See ${GUIDE}.`);
  return found[1];
};
const quoted = (text) => [...text.matchAll(/['"]([a-z_]+)['"]/g)].map((m) => m[1]);

// Untracked files are listed too, so that a new reader fails before its commit.
function sourceFiles() {
  return execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard", "api", "frontend", "admin", "mcp-server"], {
    cwd: REPO,
    encoding: "utf8",
  })
    .split("\n")
    .filter((file) => /\.(js|py|html)$/.test(file) && !/(^|\/)(tests?|node_modules)\//.test(file));
}

test("row 1: only the MMDD model names the MMDD tables", () => {
  const files = sourceFiles();
  assert.ok(files.includes(MODEL), `the scan did not find ${MODEL}`);
  const breaks = files
    .filter((file) => file !== MODEL && fs.existsSync(path.join(REPO, file)))
    .flatMap((file) =>
      read(file)
        .split("\n")
        .flatMap((line, i) => (/\bmmdd_(nodes|links|subfields|artwork|settings)\b/.test(line) ? [`${file}:${i + 1}`] : [])),
    );
  assert.deepEqual(breaks, [], `Row 1: these lines name an MMDD table. See ${GUIDE}.`);
});

test("row 1: every /mmdd route but the public feed has requireAuth", () => {
  const routes = read(ROUTE).match(/^router\.\w+\(.*$/gm) ?? [];
  const open = routes.filter((line) => !line.includes("requireAuth")).map((line) => line.match(/^router\.(\w+\("[^"]*")/)[1]);
  assert.deepEqual(open, ['get("/"', 'get("/record/:slug"', 'get("/:subfield"'], `Row 1: ${ROUTE} opened or closed a route. See ${GUIDE}.`);
});

test("row 2: the link types and the subfield characters agree", () => {
  const types = quoted(match(SCHEMA, /CHECK \(relationship_type IN \(([^)]*)\)\),\s*\n\s*PRIMARY KEY \(source_id, target_id\)/));
  assert.deepEqual(quoted(match(ROUTE, /const LINK_TYPES = \[([^\]]*)\]/)), types, `Row 2: ${ROUTE}. See ${GUIDE}.`);
  const offered = [...match(CARD, /const LINK_TYPES = \{([^}]*)\}/).matchAll(/(\w+):/g)].map((m) => m[1]);
  assert.deepEqual(offered, types, `Row 2: ${CARD}. See ${GUIDE}.`);
  assert.equal(
    match(ROUTE, /const SUBFIELD_PATTERN = \/\^\[([^\]]*)\]\+\$\//),
    match(SCHEMA, /subfield NOT GLOB '\*\[\^([^\]]*)\]\*'/),
    `Row 2: ${ROUTE} and ${SCHEMA} accept different subfield keys. See ${GUIDE}.`,
  );
});

test("row 2: a subfield key and a position accept the same characters", () => {
  assert.equal(
    match(SCHEMA, /key NOT GLOB '\*\[\^([^\]]*)\]\*'/),
    match(SCHEMA, /subfield NOT GLOB '\*\[\^([^\]]*)\]\*'/),
    `Row 2: ${SCHEMA}. See ${GUIDE}.`,
  );
});

test("row 5: the editor page reaches the routes through its data module only", () => {
  const page = "admin/assets/js/admin-mmdd-page.js";
  assert.doesNotMatch(read(page), /Admin\.api|AdminHttp|fetch\(/, `Row 5: ${page} calls the API itself. See ${GUIDE}.`);
});

test("row 8: the upload check and the renderer draw the same things", () => {
  const renderer = read("frontend/assets/js/mmdd/scene/mmdd-render-artwork.js");
  const { STYLES, SHAPE_FIELDS } = require("../lib/mmdd-artwork");
  for (const name of [...STYLES, ...Object.keys(SHAPE_FIELDS)]) {
    assert.match(renderer, new RegExp(`(["\\s]${name}["\\s:])`), `Row 8: the renderer lacks ${name}. See ${GUIDE}.`);
  }
});
