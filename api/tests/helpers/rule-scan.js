// Shared scanning for the rules-*.test.js files (TEST-11). The checks read the
// files that git tracks, so a local run and a CI run judge the same set.

const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");

const REPO = path.resolve(__dirname, "..", "..", "..");
const RULES = "setup/Vibe_coding_rules.md";
const TEST_DIR = /(^|\/)(tests?|__tests__)\//;

let listed = null;

const read = (file) => fs.readFileSync(path.join(REPO, file), "utf8");

/** A symlink to a folder is tracked too, and cannot be read as a file. */
function isRegularFile(file) {
  const full = path.join(REPO, file);
  return fs.existsSync(full) && fs.statSync(full).isFile();
}

/**
 * @param {...string} extensions Empty means every tracked file.
 * @returns {string[]} Repo-relative paths.
 */
function tracked(...extensions) {
  listed ??= execFileSync("git", ["-C", REPO, "ls-files", "-z"], { encoding: "utf8" })
    .split("\0")
    .filter((file) => file && isRegularFile(file));
  return extensions.length ? listed.filter((file) => extensions.some((ext) => file.endsWith(ext))) : listed;
}

/**
 * Tracked files that ship or run: no test folders, and not the notes in setup/.
 *
 * @param {...string} extensions
 * @returns {string[]}
 */
const source = (...extensions) => tracked(...extensions).filter((f) => !TEST_DIR.test(f) && !f.startsWith("setup/"));

/** Keeps the line breaks, so that a later match still reports the true line. */
const blank = (text) => text.replace(/[^\n]/g, " ");

/**
 * Removes comments, so that a rule named in a comment is not read as code.
 * A comment marker must start a line or follow a space: `"image/*"` and
 * `https://` are not comments.
 *
 * @param {string} text JavaScript or CSS.
 * @returns {string}
 */
const stripComments = (text) =>
  text.replace(/(^|\s)\/\*[\s\S]*?\*\//g, blank).replace(/(^|\s)\/\/[^\n]*/g, blank);

/** @returns {number} The 1-based line of a character position. */
const lineOf = (text, index) => text.slice(0, index).split("\n").length;

/**
 * @param {string} file
 * @param {string} text
 * @param {RegExp} pattern Must carry the `g` flag.
 * @returns {{file: string, line: number, text: string}[]}
 */
function matches(file, text, pattern) {
  const lines = text.split("\n");
  return [...text.matchAll(pattern)].map((m) => {
    const line = lineOf(text, m.index + m[0].length - m[0].trimStart().length);
    return { file, line, text: lines[line - 1].trim().slice(0, 100) };
  });
}

/**
 * Compares the breaks found with a list of `{ file: [count, reason] }`. A new
 * break fails, and so does a listed break that is gone, so a list only shrinks.
 *
 * @param {{file: string}[]} hits
 * @param {Record<string, [number, string]>} list
 * @returns {{added: string[], gone: string[]}}
 */
function compareList(hits, list) {
  const found = Object.groupBy(hits, (hit) => hit.file);
  const added = Object.entries(found)
    .filter(([file, all]) => all.length > (list[file]?.[0] ?? 0))
    .flatMap(([, all]) => all.map((h) => `${h.file}:${h.line}: ${h.text}`));
  const gone = Object.entries(list)
    .filter(([file, [count]]) => (found[file]?.length ?? 0) < count)
    .map(([file, [count]]) => `${file}: lists ${count}, found ${found[file]?.length ?? 0}`);
  return { added, gone };
}

/**
 * @param {string} rule Rule ID, named in the failure.
 * @param {{file: string, line: number, text: string}[]} hits
 * @param {Record<string, [number, string]>} [list] Known breaks and allowed uses.
 * @returns {void}
 */
function assertOnlyListed(rule, hits, list = {}) {
  const { added, gone } = compareList(hits, list);
  assert.deepEqual(added, [], `${rule} (${RULES}): new break. Fix the code; do not add it to the list (AG-4).`);
  assert.deepEqual(gone, [], `${rule}: a listed break is gone. Remove it from the list in this test.`);
}

module.exports = {
  REPO, RULES, read, tracked, source, stripComments, lineOf, matches, compareList, assertOnlyListed,
};
