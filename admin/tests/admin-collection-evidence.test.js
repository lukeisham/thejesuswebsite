const { test, describe } = require("node:test");
const assert = require("node:assert/strict");

const load = () => import("../assets/js/admin-collection-evidence.js");

describe("admin-collection-evidence", () => {
  test("imports cleanly", async () => {
    const mod = await load();
    assert.equal(typeof mod.openEvidenceModal, "function");
  });

  test("plans the removals, additions and order", async () => {
    const { planEvidenceChanges } = await load();

    assert.deepEqual(planEvidenceChanges([1, 2], [3, 1]), {
      removed: [2],
      added: [{ evidence_id: 3, sort_order: 0 }],
      order: [{ evidence_id: 3, sort_order: 0 }, { evidence_id: 1, sort_order: 1 }],
    });
  });

  test("plans only removals when the list is emptied", async () => {
    const { planEvidenceChanges } = await load();

    assert.deepEqual(planEvidenceChanges([1], []), { removed: [1], added: [], order: [] });
  });

  test("plans witness links under witness_id", async () => {
    const { planEvidenceChanges } = await load();

    assert.deepEqual(planEvidenceChanges([], [7], "witness_id").added, [{ witness_id: 7, sort_order: 0 }]);
  });
});
