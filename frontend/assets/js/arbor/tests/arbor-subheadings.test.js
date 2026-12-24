// Run with: node --test frontend/assets/js/arbor/tests/arbor-subheadings.test.js
const { test } = require("node:test");
const assert = require("node:assert/strict");

test("the nine People columns sit side by side, centred on the top card", async () => {
  const { subheadingColumns } = await import("../arbor-subheadings.js");
  const columns = subheadingColumns("the-sceptre-of-judah", 7140, 230);
  assert.equal(columns.length, 9);
  assert.deepEqual(columns[0], { text: "Family of Jesus", x: 5890, y: 370, width: 450 });
  const last = columns.at(-1);
  assert.equal((columns[0].x + last.x + last.width) / 2, 7240);
  assert.deepEqual(subheadingColumns("protoevangelium", 790, 230), []);
});
