import { test } from "node:test";
import assert from "node:assert/strict";
import { diagramText } from "../diagram-copy-text.js";

const element = (tagName, textContent) => ({ tagName, textContent });
const page = (header, key) => ({
  querySelectorAll: (selector) => (selector.startsWith(".diagram-picture-header") ? header : key),
});

test("the copy is a plain list of the key, ending with the credit and address", () => {
  const text = diagramText(
    page(
      [element("H2", "A diagram")],
      [element("H3", "Biblical data"), element("LI", "  First.\n   Luke 3:1. "), element("P", "A footnote.")],
    ),
    "https://example.test/d",
  );
  assert.deepEqual(text.split("\n"), [
    "A diagram",
    "",
    "Biblical data",
    "- First. Luke 3:1.",
    "",
    "A footnote.",
    "",
    "Credit: theJesuswebsite.org, CC BY-NC 4.0 (https://creativecommons.org/licenses/by-nc/4.0/)",
    "https://example.test/d",
  ]);
});

test("a page with no key still gives the credit, and warns", (t) => {
  const warn = t.mock.method(console, "warn", () => {});
  assert.match(diagramText(page([], []), "u"), /theJesuswebsite\.org/);
  assert.equal(warn.mock.callCount(), 1);
});
