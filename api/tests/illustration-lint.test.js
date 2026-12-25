"use strict";

const { describe, test, before } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const REPO = path.join(__dirname, "../..");
const PAGE = fs.readFileSync(path.join(REPO, "illustration-styles.html"), "utf8");

// Mirrors rulesOf() in illustration-lint.mjs, which reads the same cells from the DOM.
const rulesOfStyle = (id) => {
  const section = PAGE.match(new RegExp(`<section id="${id}">([\\s\\S]*?)</section>`))[1];
  return [...section.matchAll(/<tr><th scope="row">(.*?)<\/th>(.*?)<\/tr>/g)].map(([, ruleId, rest]) => {
    const [part, rule, check, words] = [...rest.matchAll(/<td>(.*?)<\/td>/g)].map((m) => m[1]);
    return { id: ruleId, part, rule, check, words };
  });
};

const STYLES = [...PAGE.matchAll(/<section id="([^"]+)">\s*<h2>/g)].map((m) => m[1]);

let lintPrompt;
let formatStyle;
before(async () => {
  ({ lintPrompt, formatStyle } = await import("../../illustration-lint.mjs"));
});

const failures = (prompt, style) =>
  lintPrompt(prompt, rulesOfStyle(style)).filter((r) => r.status === "fail").map((r) => r.detail);

// The opening line that the parables section tells the reader to copy, then the rest of a prompt.
const OPENING = PAGE.match(/<strong>Start the prompt with:<\/strong> (.*?)<\/p>/)[1];
const PARABLE =
  `${OPENING} A sower on a stony hillside. Cobalt blue, saffron, ochre, olive green and lime-white ` +
  "with a terracotta sash, flat light, wide 16:9. No watermark.";

describe("illustration-lint", () => {
  test("the page numbers its styles and rules in order, and every tested rule has words", () => {
    assert.equal(STYLES.length, 6, `found: ${STYLES.join(", ")}`);
    STYLES.forEach((style, s) => {
      const rules = rulesOfStyle(style);
      assert.match(PAGE, new RegExp(`<section id="${style}">\\s*<h2>${s + 1}\\. `));
      assert.ok(rules.length > 0, `${style}: no rule rows`);
      assert.deepEqual(rules.map((r) => r.id), rules.map((_, i) => `${s + 1}.${i + 1}`), style);
      for (const rule of rules) {
        assert.match(rule.check, /^(Must say|Must leave out|Must not say|Must mention|By eye)$/, rule.id);
        assert.equal(rule.words === "", rule.check === "By eye", rule.id);
      }
    });
  });

  test("a prompt that follows the tables passes", () => {
    assert.deepEqual(failures(PARABLE, "parables"), []);
  });

  test("a missing word and an unwanted word each fail", () => {
    const broken = PARABLE.replace("16:9", "4:5").replace("flat light", "flat light with hatching");
    assert.deepEqual(failures(broken, "parables"), ["Asks for: hatching", "Missing: 16:9"]);
  });

  test("each style's opening line passes that style's style and line rules", () => {
    for (const style of STYLES) {
      const section = PAGE.match(new RegExp(`<section id="${style}">([\\s\\S]*?)</section>`))[1];
      const opening = section.match(/<strong>Start the prompt with:<\/strong> (.*?)<\/p>/)[1];
      const rules = rulesOfStyle(style).filter((r) => ["Style", "Line", "Drawing"].includes(r.part));
      const broken = lintPrompt(opening, rules).filter((r) => r.status === "fail").map((r) => r.detail);
      assert.deepEqual(broken, [], style);
    }
  });

  test("every style rules out a watermark", () => {
    for (const style of STYLES) {
      const rules = rulesOfStyle(style).filter((r) => r.words.split("; ").includes("watermark"));
      assert.deepEqual(rules.map((r) => r.check), ["Must leave out"], style);
    }
  });

  test("asking for what must be left out fails, and a leave-out list does not", () => {
    const rules = [{ id: "x", part: "", rule: "", check: "Must leave out", words: "text; halo" }];
    assert.equal(lintPrompt("No halos, text or border.", rules)[0].status, "pass");
    assert.equal(lintPrompt("A scroll of text, no halo.", rules)[0].detail, "Asks for: text");
  });

  test("a word that must be mentioned passes asked for or ruled out", () => {
    const rules = [{ id: "x", part: "", rule: "", check: "Must mention", words: "perspective" }];
    assert.equal(lintPrompt("A cutaway in perspective.", rules)[0].status, "pass");
    assert.equal(lintPrompt("A plan, no perspective.", rules)[0].status, "pass");
    assert.equal(lintPrompt("A plan of a town.", rules)[0].detail, "Missing: perspective");
  });

  test("the copied text holds the title, the opening line and a row for each rule", () => {
    const rules = [{ id: "1.1", part: "Style", rule: "Etching", check: "Must say", words: "etching" }];
    assert.equal(
      formatStyle("1. Test", "Start the prompt with: An etching.", rules),
      "1. Test\n\nStart the prompt with: An etching.\n\n| # | Part | Rule | Check | Words |\n" +
        "| -- | -- | -- | -- | -- |\n| 1.1 | Style | Etching | Must say | etching |",
    );
  });

  test("an unknown check name fails loudly", (t) => {
    const warn = t.mock.method(console, "warn", () => {});
    const rules = [{ id: "x", part: "", rule: "", check: "Must sing", words: "song" }];
    assert.equal(lintPrompt("song", rules)[0].status, "fail");
    assert.equal(warn.mock.callCount(), 1);
  });
});
