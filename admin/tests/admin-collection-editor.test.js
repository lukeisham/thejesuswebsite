// The pure parts of the collection editor: what a save sends, and a move.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");

const load = () => import("../assets/js/admin-collection-editor.js");

describe("admin-collection-editor", () => {
  test("imports cleanly without a page", async () => {
    assert.equal(typeof (await load()).toSaveItems, "function");
  });

  test("sends only the fields of each kind", async () => {
    const { toSaveItems } = await load();
    const [record, slide] = toSaveItems([
      { kind: "record", record_type: "evidence", record_id: 1, record: { title: "shown only" } },
      { kind: "slide", image: "/assets/a.jpg", width: 1, height: 2, title: "T" },
    ]);
    assert.deepEqual(record, { kind: "record", record_type: "evidence", record_id: 1 });
    assert.equal(slide.credit, "");
    assert.equal("record_type" in slide, false);
  });

  test("moves an item one place and stops at the ends", async () => {
    const { moved } = await load();
    assert.deepEqual(moved([1, 2, 3], 2, -1), [1, 3, 2]);
    assert.deepEqual(moved([1, 2, 3], 0, -1), [1, 2, 3]);
  });
});
