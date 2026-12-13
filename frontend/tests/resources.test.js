import { test } from "node:test";
import assert from "node:assert/strict";
import { esvPassageUrl } from "../assets/js/resources.js";

test("a verse links to its passage page on esv.org", () => {
  assert.equal(esvPassageUrl("Psalm 40:6-8"), "https://www.esv.org/Psalm+40:6-8/");
});

test("stray spaces in a stored reference do not reach the address", () => {
  assert.equal(esvPassageUrl(" 1  Samuel 2:1 "), "https://www.esv.org/1+Samuel+2:1/");
});
