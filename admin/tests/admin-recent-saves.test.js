// Smoke test of the row text in admin/assets/js/admin-recent-saves.js.

const { test } = require("node:test");
const assert = require("node:assert/strict");

test("a row names the record, the people and a readable fallback", async () => {
  globalThis.document = { addEventListener() {} };
  const { saveCells } = await import("../assets/js/admin-recent-saves.js");
  const cells = saveCells({
    record_type: "blog-posts", record_id: 7, title: null,
    created_by: null, updated_by: "mary", updated_at: "2026-01-02 03:04:05",
  });
  assert.deepEqual(cells.slice(0, 4), ["#7", "blog posts", "Not recorded", "mary"]);
  assert.equal(cells[4], new Date("2026-01-02T03:04:05Z").toLocaleString());
});
