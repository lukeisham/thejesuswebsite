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
before(async () => {
  ({ lintPrompt } = await import("../../illustration-lint.mjs"));
});

const failures = (prompt, style) =>
  lintPrompt(prompt, rulesOfStyle(style)).filter((r) => r.status === "fail").map((r) => r.detail);

const PARABLE =
  "Ligne claire folk story of a sower, bold even outlines. Cobalt blue, saffron, ochre, olive green and " +
  "lime-white with a terracotta sash, flat light, wide 16:9. No photorealism, no 3D render, no gradients, " +
  "no glossy shading, no cast shadows, no anime, no text, no letters, no watermark, no signature.";

describe("illustration-lint", () => {
  test("the page numbers its styles and rules in order, and every tested rule has words", () => {
    assert.equal(STYLES.length, 6, `found: ${STYLES.join(", ")}`);
    STYLES.forEach((style, s) => {
      const rules = rulesOfStyle(style);
      assert.match(PAGE, new RegExp(`<section id="${style}">\\s*<h2>${s + 1}\\. `));
      assert.ok(rules.length > 0, `${style}: no rule rows`);
      assert.deepEqual(rules.map((r) => r.id), rules.map((_, i) => `${s + 1}.${i + 1}`), style);
      for (const rule of rules) {
        assert.match(rule.check, /^(Must say|Must leave out|Must not say|By eye)$/, rule.id);
        assert.equal(rule.words === "", rule.check === "By eye", rule.id);
      }
    });
  });

  test("a prompt that follows the tables passes", () => {
    assert.deepEqual(failures(PARABLE, "parables"), []);
  });

  test("a missing word, an unwanted word and a missing leave-out each fail", () => {
    const broken = PARABLE.replace("16:9", "4:5").replace("flat light", "flat light with hatching")
      .replace(" no watermark,", "");
    assert.deepEqual(failures(broken, "parables"), [
      "Asks for: hatching",
      "Missing: 16:9",
      "Does not rule out: watermark",
    ]);
  });

  test("asking for what must be left out fails, and a leave-out list does not", () => {
    const rules = [{ id: "x", part: "", rule: "", check: "Must leave out", words: "text; halo" }];
    assert.equal(lintPrompt("No halos, text or border.", rules)[0].status, "pass");
    assert.equal(lintPrompt("A scroll of text, no halo.", rules)[0].detail, "Asks for: text");
  });

  test("an unknown check name fails loudly", (t) => {
    const warn = t.mock.method(console, "warn", () => {});
    const rules = [{ id: "x", part: "", rule: "", check: "Must sing", words: "song" }];
    assert.equal(lintPrompt("song", rules)[0].status, "fail");
    assert.equal(warn.mock.callCount(), 1);
  });
});
