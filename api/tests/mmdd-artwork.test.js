// Smoke test of api/lib/mmdd-artwork.js with invented diagram files.

const { test } = require("node:test");
const assert = require("node:assert/strict");
const { checkArtwork, MAX_SHAPES } = require("../lib/mmdd-artwork");

const rect = { type: "rect", style: "fill", x: 0, y: 0, width: 10, height: 10 };
const file = (shapes, depth = 0) => ({ layers: [{ depth, shapes }] });

test("a good file passes unchanged", () => {
  const input = file([rect, { type: "path", style: "line", d: "M0 0 L10 10 Z" }]);
  assert.deepEqual(checkArtwork(input), { artwork: input, fault: null });
});

test("a script, a link, a colour and an unknown type are refused", () => {
  for (const shape of [
    { ...rect, onload: "x()" },
    { ...rect, href: "https://example.invalid" },
    { ...rect, style: "#ff0000" },
    { type: "script", style: "line" },
    { type: "path", style: "line", d: "url(x)" },
    { type: "__proto__", style: "line" },
  ]) {
    assert.equal(checkArtwork(file([shape])).artwork, null, JSON.stringify(shape));
  }
});

test("too many shapes, a bad depth and a large file are refused", () => {
  assert.match(checkArtwork(file(Array(MAX_SHAPES + 1).fill(rect))).fault, /shapes/);
  assert.match(checkArtwork(file([rect], 9000)).fault, /depth/);
  const long = { type: "path", style: "line", d: "L1 1 ".repeat(9000) };
  assert.match(checkArtwork(file([long])).fault, /40 KB/);
});
