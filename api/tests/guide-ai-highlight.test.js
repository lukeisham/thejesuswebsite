// Guide test for setup/ARCHITECTURE/ai-highlight.md ("Cross-module behaviour", rows 1 to 4, 6 and 7).
// Reads source files as text; no behaviour is run.

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

const GUIDE = "setup/ARCHITECTURE/ai-highlight.md";
const read = (file) => fs.readFileSync(path.resolve(__dirname, "../..", file), "utf8");

const { AI_USE_KEYS } = require("../lib/ai-uses");
const PUBLIC = read("frontend/assets/js/utils/ai-highlight.js");
const ADMIN = read("admin/assets/js/admin-ai-uses.js");

/** The [key, label] pairs of one exported list. */
function typeRows(text, name) {
  const list = new RegExp(`${name} = \\[([\\s\\S]*?)\\n\\];`).exec(text);
  return list ? [...list[1].matchAll(/(?:key: |\[)"([a-z]+)",(?:\s*label:)? "([^"]+)"/g)].map((m) => [m[1], m[2]]) : [];
}

const washes = (file) => [...read(file).matchAll(/--ai-[a-z]+: [^;]+;/g)].map((m) => m[0]).sort();

test("row 1: the public page and the editors hold the keys of ai-uses.js", () => {
  for (const [name, rows] of [["ai-highlight.js", typeRows(PUBLIC, "AI_TYPES")], ["admin-ai-uses.js", typeRows(ADMIN, "AI_USE_TYPES")]]) {
    assert.deepEqual(rows.map((row) => row[0]).sort(), [...AI_USE_KEYS].sort(), `${GUIDE} row 1: ${name} differs from api/lib/ai-uses.js.`);
  }
});

test("row 1: the public page and the editors show them in one order", () => {
  assert.deepEqual(typeRows(ADMIN, "AI_USE_TYPES"), typeRows(PUBLIC, "AI_TYPES"), `${GUIDE} row 1: the two lists differ.`);
});

test("row 2: both variables.css files hold the same washes", () => {
  const publicWashes = washes("frontend/assets/css/base/variables.css");
  assert.equal(publicWashes.length, AI_USE_KEYS.length);
  assert.deepEqual(washes("admin/assets/css/admin-base/variables.css"), publicWashes, `${GUIDE} row 2: the washes differ.`);
});

test("row 3: the words have no border or box", () => {
  const css = read("frontend/assets/css/components/ai-highlight.css");
  const rules = [...css.matchAll(/([^{}]*\.ai-line__word[^{}]*)\{([^}]*)\}/g)];
  assert.ok(rules.length > 0);
  for (const [, selector, body] of rules) {
    assert.ok(!/(^|\s)(border(?!-radius)|box-shadow)(-[a-z]+)?:\s*(?!0|none)/.test(body), `${GUIDE} row 3: ${selector.trim()} draws a box.`);
  }
});

test("row 4: the Home and About pages draw their own line", () => {
  const script = read("frontend/assets/js/site-page.js");
  assert.match(script, /renderAiLine\(/, `${GUIDE} row 4: site-page.js does not draw the line.`);
  for (const page of ["frontend/index.html", "frontend/about.html"]) {
    const html = read(page);
    assert.match(html, /id="ai-declaration"/, `${GUIDE} row 4: ${page} has no place for the line.`);
    assert.match(html, /src="\/assets\/js\/site-page\.js"/, `${GUIDE} row 4: ${page} does not load site-page.js.`);
    const uses = /data-ai-uses="([^"]*)"/.exec(html)?.[1].split(",").filter(Boolean) ?? [];
    assert.ok(uses.every((key) => AI_USE_KEYS.includes(key)), `${GUIDE} row 4: ${page} declares an unknown key.`);
  }
});

test("row 6: the editor sets the bands that its stylesheet draws", () => {
  assert.match(read("admin/assets/js/admin-rich-text-editor.js"), /--ai-bands: linear-gradient/, `${GUIDE} row 6: the editor sets no bands.`);
  assert.match(read("admin/assets/css/admin-components/ai-highlight.css"), /var\(--ai-bands\)/, `${GUIDE} row 6: the stylesheet draws no bands.`);
});

test("row 7: the highlighter and the editor handle share the selection names", () => {
  const editor = read("admin/assets/js/admin-rich-text-editor.js");
  const highlighter = read("admin/assets/js/admin-ai-highlight.js");
  for (const name of ["aiUses", "addSelectionListener"]) {
    assert.match(editor, new RegExp(`^    ${name}: function`, "m"), `${GUIDE} row 7: the editor handle has no ${name}.`);
    assert.match(highlighter, new RegExp(`\\.${name}\\(`), `${GUIDE} row 7: the highlighter does not call ${name}.`);
  }
});
