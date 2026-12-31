// Guide test for setup/ARCHITECTURE/diagram-pictures.md.
//
// This file does not test behaviour. It reads source files as text and fails
// when code breaks a rule that the guide states. Each failure message names
// the rule, the file and line, and the guide.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

const REPO = path.resolve(__dirname, "..", "..");
const GUIDE = "setup/ARCHITECTURE/diagram-pictures.md";

function read(relPath) {
  return fs.readFileSync(path.join(REPO, relPath), "utf8");
}

// ── Row 3: each diagram picture page offers the full-screen view ────────────

describe(`${GUIDE} row 3: each diagram picture page offers the full-screen view`, () => {
  const root = "frontend/evidence";
  const pages = fs
    .readdirSync(path.join(REPO, root))
    .filter((name) => name.endsWith(".html"))
    .map((name) => ({ name, html: read(`${root}/${name}`) }))
    .filter(({ html }) => html.includes('id="diagram-picture-viewport"'));
  const needed = ['id="diagram-fullscreen-toggle"', "pages/diagram-picture-fullscreen.css"];
  const lacking = (html) => needed.filter((needle) => !html.includes(needle));

  test("the scan finds the diagram picture pages", () => {
    assert.ok(pages.length > 0, `${GUIDE} row 3: found no diagram picture page under ${root}/.`);
  });

  test("each page has the button and the stylesheet", () => {
    for (const { name, html } of pages) {
      assert.deepEqual(lacking(html), [], `${GUIDE} row 3: ${root}/${name}:1 lacks a full-screen part.`);
    }
  });

  test("a page without them is found", () => {
    assert.deepEqual(lacking("<footer></footer>"), needed);
  });

  test("Escape is heard in the capture phase, before the sidebar", () => {
    const rel = "frontend/assets/js/diagram-picture/diagram-picture-fullscreen.js";
    assert.match(
      read(rel),
      /addEventListener\("keydown", onKeyDown, true\)/,
      `${GUIDE} row 3: ${rel} must listen for Escape in the capture phase.`,
    );
  });
});
