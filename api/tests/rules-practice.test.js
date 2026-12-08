// Advice checks (TEST-11, level `warn`): they print and never fail. A warning
// becomes a failing check only after its present breaks are decided.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const { read, tracked, source, matches } = require("./helpers/rule-scan");

const SHOWN = 5;
// The arbor editor canvas has no viewBox (D-006).
const NO_VIEWBOX_ALLOWED = ["admin/assets/js/admin-arbor/arbor-canvas.js"];
// These keep their own heading format (DOC-2 and the Documentation Rules).
const OWN_FORMAT = /(^|\/)(CLAUDE|SKILL|issues|Decisions_log|Classifier_decisions|Vibe_coding_rules)\.md$|^setup\/(CHECKLISTS|STYLE_GUIDE)\//;

const svgWithNoViewBox = (file, text) => matches(file, text, /<svg\b(?![^>]*viewBox)[^>]*>/g);
const unnumberedHeadings = (file, text) =>
  matches(file, text.replace(/^```[\s\S]*?^```/gm, (block) => block.replace(/[^\n]/g, "")), /^## (?!\d|§).*$/gm);

function warn(t, rule, hits) {
  if (!hits.length) return;
  const files = new Set(hits.map((hit) => hit.file)).size;
  t.diagnostic(`WARN ${rule}: ${hits.length} in ${files} file(s)`);
  hits.slice(0, SHOWN).forEach((hit) => t.diagnostic(`  ${hit.file}:${hit.line}`));
}

describe("rules: practice", () => {
  test("SVG-1: an <svg> has a viewBox", (t) => {
    const files = source(".html", ".svg", ".js").filter((f) => !NO_VIEWBOX_ALLOWED.includes(f));
    assert.ok(files.length > 100, "The scan found too few files.");
    warn(t, "SVG-1", files.flatMap((file) => svgWithNoViewBox(file, read(file))));
  });

  test("DOC-2: each ## heading has a number", (t) => {
    const files = tracked(".md").filter((f) => !OWN_FORMAT.test(f));
    assert.ok(files.length > 50, "The scan found too few documents.");
    warn(t, "DOC-2", files.flatMap((file) => unnumberedHeadings(file, read(file))));
  });
});

describe("rules: practice scans can fail", () => {
  test("each scan reports its pattern", () => {
    assert.equal(svgWithNoViewBox("a.html", '<svg width="1">').length, 1);
    assert.equal(svgWithNoViewBox("a.html", '<svg viewBox="0 0 1 1">').length, 0);
    assert.equal(unnumberedHeadings("a.md", "## Setup\n## 1. Setup\n```\n## code\n```\n").length, 1);
  });
});
