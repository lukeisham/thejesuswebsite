// Admin editor panels are classic scripts that share one global scope. Two
// panels that declare the same top-level function or variable name silently
// overwrite each other, so the later script's value serves both. This scan
// fails on that case for the panel names that the essay editor loads together.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const JS_DIR = path.join(__dirname, "..", "assets", "js");

const PANEL_GLOBALS = ["mountEditorPanel", "HINT_TEXT"];

/**
 * The admin script files whose top-level `function NAME(` declarations would
 * share the global scope with the others.
 *
 * @param {string} dir
 * @returns {Array<{file: string, text: string}>}
 */
function readAdminScripts(dir) {
  return fs
    .readdirSync(dir)
    .filter((name) => name.endsWith(".js"))
    .map((name) => ({ file: name, text: fs.readFileSync(path.join(dir, name), "utf8") }));
}

/**
 * Files that declare `function NAME(` or `var NAME` at column 0, which is a
 * global in a classic script.
 *
 * @param {Array<{file: string, text: string}>} scripts
 * @param {string} name
 * @returns {string[]}
 */
function filesDeclaring(scripts, name) {
  const pattern = new RegExp(`^(?:function ${name}\\(|var ${name}\\b)`, "m");
  return scripts.filter((script) => pattern.test(script.text)).map((script) => script.file);
}

describe("admin panel scripts share one global name each", () => {
  test("each panel global is declared by one admin script", () => {
    const scripts = readAdminScripts(JS_DIR);
    for (const name of PANEL_GLOBALS) {
      const files = filesDeclaring(scripts, name);
      assert.ok(
        files.length <= 1,
        `${name} is declared at the top level of ${files.join(" and ")}. ` +
          "Rename one so the later script does not overwrite the other.",
      );
    }
  });

  test("a second declaration of a panel name is rejected", () => {
    const scripts = readAdminScripts(JS_DIR);
    const broken = [
      ...scripts,
      { file: "fake-panel.js", text: "function mountEditorPanel(container, opts) {}\n" },
    ];
    const before = filesDeclaring(scripts, "mountEditorPanel").length;
    assert.equal(filesDeclaring(broken, "mountEditorPanel").length, before + 1);
    assert.ok(filesDeclaring(broken, "mountEditorPanel").length > 1);
  });
});
