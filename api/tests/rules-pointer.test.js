// Pointer check (TEST-11, mark `pointer`): each repo path that a guide names
// exists. setup/scripts/check-architecture-docs.js does the scan. This file
// reads its report, so a change to that report format breaks this test.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");
const { spawnSync } = require("child_process");
const { REPO, read, source, stripComments, lineOf } = require("./helpers/rule-scan");

const CHECKER = "setup/scripts/check-architecture-docs.js";
// Output folders that git ignores, so a clean clone does not hold them.
const MADE_AT_RUN_TIME = ["api/perf-results"];
const SPRITE = "frontend/assets/images/feather-sprite.svg";
const TIMELINE_ZOOM = "frontend/assets/js/timeline/timeline-zoom.js";

/** @returns {string[]} The dead paths in the checker's report. */
const deadPaths = (report) =>
  [...report.replace(/\x1b\[\d+m/g, "").matchAll(/✗\s+:\d+\s+(.+)$/gm)].map((m) => m[1].trim());

/** @returns {Set<string>} The symbol ids in the icon sprite. */
const spriteSymbols = (svg) => new Set([...svg.matchAll(/<symbol\b[^>]*?\bid="(icon-[\w-]+)"/g)].map((m) => m[1]));

/** @returns {{file: string, line: number, name: string}[]} Each `#icon-…` sprite reference. */
const spriteRefs = (file, text) =>
  [...text.matchAll(/#(icon-[\w-]+)/g)].map((m) => ({ file, line: lineOf(text, m.index), name: m[1] }));

/** Dynamic callers pass the icon name as a string, so the literal is the reference. */
const iconLiterals = (file, text) =>
  [...text.matchAll(/(["'`])(icon-[\w-]+)\1/g)].map((m) => ({ file, line: lineOf(text, m.index), name: m[2] }));

/** @returns {string[]} The references that name no symbol in the sprite. */
const unknownIcons = (refs, symbols) =>
  refs.filter((ref) => !symbols.has(ref.name)).map((ref) => `${ref.file}:${ref.line}: ${ref.name}`);

/** @returns {string[]} Names a text declares (`--name:`) or sets from script (`setProperty("--name")`). */
const declaredVars = (text) => [
  ...[...text.matchAll(/(^|[\s{;"'`(,])(--[A-Za-z][\w-]*)\s*:/gm)].map((m) => m[2]),
  ...[...text.matchAll(/setProperty\(\s*["'`](--[\w-]+)/g)].map((m) => m[1]),
];

/**
 * Each `var(--name)` use. A name built by concatenation (`"var(--ai-" + key`)
 * has no complete name to check, so only a name that closes with `,` or `)` counts.
 *
 * @returns {{file: string, line: number, name: string}[]}
 */
const varUses = (file, text) =>
  [...text.matchAll(/(?<![\w-])var\(\s*(--[\w-]+)(?=\s*[,)])/g)].map((m) => ({ file, line: lineOf(text, m.index), name: m[1] }));

/** @returns {string[]} The uses whose name no declaration or setProperty gives. */
const undefinedVars = (uses, declared) =>
  uses.filter((use) => !declared.has(use.name)).map((use) => `${use.file}:${use.line}: ${use.name}`);

/** Comments hold example text such as `var(--name)`, so they are not read as uses. */
const scanText = (file, text) => (/\.(css|js)$/.test(file) ? stripComments(text) : text);

describe("rules: pointer", () => {
  test("each path in the architecture guides exists", () => {
    const run = spawnSync(process.execPath, [path.join(REPO, CHECKER)], { encoding: "utf8" });
    assert.match(run.stdout, /\d{2,} path reference\(s\) checked/, `${CHECKER} checked no paths: ${run.stderr}`);
    const dead = deadPaths(run.stdout);
    assert.equal(run.status !== 0, dead.length > 0, `${CHECKER} failed, but this test read no dead path.`);
    assert.deepEqual(dead.filter((p) => !MADE_AT_RUN_TIME.includes(p)), [], `Run: node ${CHECKER}`);
  });
});

describe("rules: icon sprite references (pointer)", () => {
  test("each #icon-x reference in frontend/ and admin/ names a sprite symbol", () => {
    const symbols = spriteSymbols(read(SPRITE));
    assert.ok(symbols.size > 0, `The scan found no symbol in ${SPRITE}.`);
    const refs = source(".html", ".js")
      .filter((file) => /^(frontend|admin)\//.test(file))
      .flatMap((file) => spriteRefs(file, read(file)));
    assert.ok(refs.length > 0, "The scan found no sprite reference.");
    assert.deepEqual(unknownIcons(refs, symbols), [], `Add the symbol to ${SPRITE} or fix the id.`);
  });

  test("each icon-… literal in timeline-zoom.js names a sprite symbol", () => {
    const symbols = spriteSymbols(read(SPRITE));
    const literals = iconLiterals(TIMELINE_ZOOM, read(TIMELINE_ZOOM));
    assert.ok(literals.length > 0, `The scan found no icon literal in ${TIMELINE_ZOOM}.`);
    assert.deepEqual(unknownIcons(literals, symbols), [], `Add the symbol to ${SPRITE} or fix the id.`);
  });
});

describe("rules: icon sprite check can fail", () => {
  const symbols = new Set(["icon-x"]);

  test("a planted reference to a missing symbol is reported", () => {
    const refs = spriteRefs("planted.html", '<use href="/a.svg#icon-nope"></use>\n<use href="/a.svg#icon-x"></use>');
    assert.deepEqual(unknownIcons(refs, symbols), ["planted.html:1: icon-nope"]);
  });

  test("a planted icon literal with no symbol is reported", () => {
    const literals = iconLiterals("planted.js", 'controlButton("icon-gone", "Zoom", () => {});');
    assert.deepEqual(unknownIcons(literals, symbols), ["planted.js:1: icon-gone"]);
  });
});

describe("rules: CSS variables (CSS-2)", () => {
  test("each var(--name) in frontend/, admin/ and api/ has a declaration or setProperty", () => {
    // Vendor code is copied in from outside, so its variables are not ours to declare.
    const files = source(".css", ".html", ".js")
      .filter((file) => /^(frontend|admin|api)\//.test(file) && !/(^|\/)vendor\//.test(file));
    const texts = files.map((file) => [file, scanText(file, read(file))]);
    const declared = new Set(texts.flatMap(([, text]) => declaredVars(text)));
    const uses = texts.flatMap(([file, text]) => varUses(file, text));
    assert.ok(declared.size > 0, "The scan found no declared variable.");
    assert.ok(uses.length > 0, "The scan found no var(--name) use.");
    assert.deepEqual(undefinedVars(uses, declared), [], "Declare the variable in variables.css or fix the name.");
  });
});

describe("rules: CSS variable check can fail", () => {
  test("a planted var with no declaration is reported", () => {
    const uses = varUses("planted.css", "a { color: var(--planted-missing); }\nb { color: var(--planted-set); }");
    assert.deepEqual(undefinedVars(uses, new Set(["--planted-set"])), ["planted.css:1: --planted-missing"]);
  });

  test("a declaration and a setProperty both count as declarations", () => {
    assert.deepEqual(declaredVars(":root { --planted-css: 1; }"), ["--planted-css"]);
    assert.deepEqual(declaredVars('el.style.setProperty("--planted-js", "1")'), ["--planted-js"]);
  });

  test("a var() inside a comment is not read as a use", () => {
    assert.deepEqual(varUses("planted.js", stripComments("// var(--planted-comment)")), []);
  });
});

describe("rules: pointer check can fail", () => {
  test("a dead path is read from the report", () => {
    assert.deepEqual(deadPaths("  \x1b[31m✗\x1b[0m \x1b[2m:64\x1b[0m api/gone.js\n"), ["api/gone.js"]);
  });
});
