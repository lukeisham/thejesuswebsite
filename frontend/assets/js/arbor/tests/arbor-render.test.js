// Arbor render tests — uses node:test + node:assert.
// Tests the position-vs-BFS-fallback decision in arbor-render.js.
// The render module itself uses ES imports that can't be vm-sandboxed,
// so these tests exercise the decision logic directly.
//
// Run with: node --test frontend/assets/js/arbor/tests/arbor-render.test.js

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");

// ── Replicate the position-vs-fallback logic from arbor-render.js ────────────
// The render module keeps each valid saved x/y, and gives a BFS position to
// each node without one.

const NODE_WIDTH = 200;
const NODE_HEIGHT = 80;
const H_GAP = 50;
const V_GAP = 80;
const TOP_MARGIN = 40;
const LEFT_MARGIN = 40;

/**
 * Check if all nodes have valid saved positions (mirrors renderArbor logic).
 * @param {Array} nodes
 * @returns {boolean}
 */
function allHaveSavedPositions(nodes) {
  for (const node of nodes) {
    if (
      node.x == null ||
      node.y == null ||
      !Number.isFinite(node.x) ||
      !Number.isFinite(node.y)
    ) {
      return false;
    }
  }
  return true;
}

/**
 * Build saved positions map from nodes (mirrors the mirror path in renderArbor).
 * @param {Map<number, Object>} nodesById
 * @returns {Map<number, { x: number, y: number }>}
 */
function buildSavedPositions(nodesById) {
  const positions = new Map();
  for (const [nodeId, node] of nodesById) {
    positions.set(nodeId, { x: node.x, y: node.y });
  }
  return positions;
}

/**
 * BFS level-based layout (mirrors computeLayout in arbor-render.js).
 * Simplified version — only checks that positions are generated.
 * @param {number} rootId
 * @param {Map<number, Object>} nodesById
 * @param {Map<number, Array<{ targetId: number }>>} adjacency
 * @returns {Map<number, { x: number, y: number }>}
 */
function computeBFSLayout(rootId, nodesById, adjacency) {
  const positions = new Map();
  const levels = [];
  const visited = new Set();
  let current = [rootId];
  visited.add(rootId);

  while (current.length > 0) {
    levels.push([...current]);
    const next = [];
    for (const nodeId of current) {
      const children = adjacency.get(nodeId) || [];
      for (const child of children) {
        if (!visited.has(child.targetId)) {
          visited.add(child.targetId);
          next.push(child.targetId);
        }
      }
    }
    current = next;
  }

  const maxWidth = Math.max(...levels.map((l) => l.length), 1);
  const levelWidth = maxWidth * (NODE_WIDTH + H_GAP) - H_GAP;

  for (let depth = 0; depth < levels.length; depth++) {
    const levelNodes = levels[depth];
    const rowWidth = levelNodes.length * (NODE_WIDTH + H_GAP) - H_GAP;
    const startX = (levelWidth - rowWidth) / 2;

    for (let i = 0; i < levelNodes.length; i++) {
      positions.set(levelNodes[i], {
        x: LEFT_MARGIN + startX + i * (NODE_WIDTH + H_GAP),
        y: TOP_MARGIN + depth * (NODE_HEIGHT + V_GAP),
      });
    }
  }

  return positions;
}

// ── Tests ──────────────────────────────────────────────────────────────────────

describe("arbor-render: position-vs-fallback decision", function () {
  test("allHaveSavedPositions returns true when all nodes have valid x/y", function () {
    const nodes = [
      { id: 1, x: 100, y: 200 },
      { id: 2, x: 300, y: 400 },
    ];
    assert.equal(allHaveSavedPositions(nodes), true);
  });

  test("allHaveSavedPositions returns false when any node has null x", function () {
    const nodes = [
      { id: 1, x: 100, y: 200 },
      { id: 2, x: null, y: 100 },
    ];
    assert.equal(allHaveSavedPositions(nodes), false);
  });

  test("allHaveSavedPositions returns false when any node has null y", function () {
    const nodes = [
      { id: 1, x: 100, y: null },
      { id: 2, x: 300, y: 400 },
    ];
    assert.equal(allHaveSavedPositions(nodes), false);
  });

  test("allHaveSavedPositions returns false for Infinity values", function () {
    const nodes = [
      { id: 1, x: Infinity, y: 200 },
      { id: 2, x: 300, y: 400 },
    ];
    assert.equal(allHaveSavedPositions(nodes), false);
  });

  test("allHaveSavedPositions returns false for NaN values", function () {
    const nodes = [
      { id: 1, x: 100, y: 200 },
      { id: 2, x: 300, y: NaN },
    ];
    assert.equal(allHaveSavedPositions(nodes), false);
  });

  test("allHaveSavedPositions returns true for float values", function () {
    const nodes = [
      { id: 1, x: 100.5, y: 200.75 },
      { id: 2, x: 0, y: -50 },
      { id: 3, x: -100, y: 0 },
    ];
    assert.equal(allHaveSavedPositions(nodes), true);
  });

  test("buildSavedPositions uses saved x/y verbatim", function () {
    const nodesById = new Map();
    nodesById.set(1, { id: 1, title: "A", x: 100, y: 200 });
    nodesById.set(2, { id: 2, title: "B", x: 300, y: 400 });

    const positions = buildSavedPositions(nodesById);
    assert.equal(positions.get(1).x, 100);
    assert.equal(positions.get(1).y, 200);
    assert.equal(positions.get(2).x, 300);
    assert.equal(positions.get(2).y, 400);
  });

  test("BFS layout generates finite positions for all nodes", function () {
    const nodesById = new Map();
    nodesById.set(1, { id: 1, title: "Root" });
    nodesById.set(2, { id: 2, title: "Child 1" });
    nodesById.set(3, { id: 3, title: "Child 2" });

    const adjacency = new Map();
    adjacency.set(1, [{ targetId: 2 }, { targetId: 3 }]);
    adjacency.set(2, []);
    adjacency.set(3, []);

    const positions = computeBFSLayout(1, nodesById, adjacency);

    assert.equal(positions.size, 3);
    for (const [id, pos] of positions) {
      assert.ok(
        Number.isFinite(pos.x),
        "node " + id + " x should be finite, got " + pos.x,
      );
      assert.ok(
        Number.isFinite(pos.y),
        "node " + id + " y should be finite, got " + pos.y,
      );
    }
  });

  test("BFS layout positions root at top with children below", function () {
    const nodesById = new Map();
    nodesById.set(1, { id: 1, title: "Root" });
    nodesById.set(2, { id: 2, title: "Child" });

    const adjacency = new Map();
    adjacency.set(1, [{ targetId: 2 }]);
    adjacency.set(2, []);

    const positions = computeBFSLayout(1, nodesById, adjacency);

    const rootY = positions.get(1).y;
    const childY = positions.get(2).y;
    assert.ok(childY > rootY, "child should be below root");
  });

  test("BFS layout uses LEFT_MARGIN for root when alone", function () {
    const nodesById = new Map();
    nodesById.set(1, { id: 1, title: "Solo" });
    const adjacency = new Map();
    adjacency.set(1, []);

    const positions = computeBFSLayout(1, nodesById, adjacency);
    // LEVEL_WIDTH = 1 * (200 + 50) - 50 = 200, startX = (200 - 200) / 2 = 0
    // x = 40 + 0 + 0 * 250 = 40
    assert.equal(positions.get(1).x, LEFT_MARGIN);
    assert.equal(positions.get(1).y, TOP_MARGIN);
  });

  test("integration: decision uses saved when all valid, BFS when any invalid", function () {
    const nodesWithAll = [
      { id: 1, x: 100, y: 200 },
      { id: 2, x: 300, y: 400 },
    ];
    const nodesWithNull = [
      { id: 1, x: 100, y: 200 },
      { id: 2, x: null, y: 100 },
    ];

    assert.equal(allHaveSavedPositions(nodesWithAll), true);
    assert.equal(allHaveSavedPositions(nodesWithNull), false);

    const nodesById = new Map();
    for (const n of nodesWithAll) nodesById.set(n.id, n);
    const saved = buildSavedPositions(nodesById);
    assert.equal(saved.get(1).x, 100);
    assert.equal(saved.get(2).x, 300);

    // When any null: use BFS (positions won't match saved)
    const nodesById2 = new Map();
    for (const n of nodesWithNull) nodesById2.set(n.id, n);
    const adjacency = new Map();
    adjacency.set(1, [{ targetId: 2 }]);
    adjacency.set(2, []);
    const bfs = computeBFSLayout(1, nodesById2, adjacency);
    // BFS layout won't have y=200 for node 1
    assert.notEqual(bfs.get(1).y, 200);
  });

  test("per-node fallback: nodes with saved positions keep them, unplaced nodes get BFS fallback", function () {
    // Simulates the per-node fallback logic in renderArbor.
    // Node 1 has a saved position at (500, 300). Node 2 has no position (null x/y).
    // After per-node fallback: node 1 should stay at (500, 300); node 2 should
    // get a BFS-computed fallback (not overlapping node 1).

    const nodesById = new Map();
    nodesById.set(1, { id: 1, title: "Placed", x: 500, y: 300 });
    nodesById.set(2, { id: 2, title: "Unplaced", x: null, y: null });

    const adjacency = new Map();
    adjacency.set(1, [{ targetId: 2 }]);
    adjacency.set(2, []);

    // Build saved-positions for nodes with valid x/y.
    const savedPositions = new Map();
    const unplacedNodeIds = [];
    for (const [nodeId, node] of nodesById) {
      if (
        node.x != null &&
        node.y != null &&
        Number.isFinite(node.x) &&
        Number.isFinite(node.y)
      ) {
        savedPositions.set(nodeId, { x: node.x, y: node.y });
      } else {
        unplacedNodeIds.push(nodeId);
      }
    }

    // Merge: saved positions + BFS for unplaced only.
    const merged = new Map(savedPositions);
    const fallback = computeBFSLayout(1, nodesById, adjacency);
    for (const nodeId of unplacedNodeIds) {
      const fb = fallback.get(nodeId);
      if (fb) merged.set(nodeId, fb);
    }

    // Node 1 must keep its saved position exactly.
    assert.equal(merged.get(1).x, 500);
    assert.equal(merged.get(1).y, 300);

    // Node 2 must get a fallback position (not undefined).
    assert.ok(merged.has(2), "unplaced node should get a fallback");
    assert.ok(Number.isFinite(merged.get(2).x));
    assert.ok(Number.isFinite(merged.get(2).y));

    // Node 2's fallback should NOT equal the saved position of node 1
    // (validation that fallback doesn't just reuse the wrong position).
    assert.notEqual(merged.get(2).x, 500);
  });

  test("per-node fallback: mixed set preserves all placed nodes", function () {
    // 3 nodes: two placed, one unplaced. Both placed nodes keep their positions.
    const nodesById = new Map();
    nodesById.set(1, { id: 1, title: "A", x: 100, y: 50 });
    nodesById.set(2, { id: 2, title: "B", x: 700, y: 400 });
    nodesById.set(3, { id: 3, title: "C", x: null, y: null });

    const adjacency = new Map();
    adjacency.set(1, [{ targetId: 2 }, { targetId: 3 }]);
    adjacency.set(2, []);
    adjacency.set(3, []);

    const savedPositions = new Map();
    const unplacedNodeIds = [];
    for (const [nodeId, node] of nodesById) {
      if (
        node.x != null &&
        node.y != null &&
        Number.isFinite(node.x) &&
        Number.isFinite(node.y)
      ) {
        savedPositions.set(nodeId, { x: node.x, y: node.y });
      } else {
        unplacedNodeIds.push(nodeId);
      }
    }

    const merged = new Map(savedPositions);
    const fallback = computeBFSLayout(1, nodesById, adjacency);
    for (const nodeId of unplacedNodeIds) {
      const fb = fallback.get(nodeId);
      if (fb) merged.set(nodeId, fb);
    }

    assert.equal(merged.get(1).x, 100);
    assert.equal(merged.get(1).y, 50);
    assert.equal(merged.get(2).x, 700);
    assert.equal(merged.get(2).y, 400);
    assert.ok(merged.has(3));
    assert.ok(Number.isFinite(merged.get(3).x));
  });
});

// ── Branch headings, run against the real module and a fake DOM ──────────────

describe("arbor-render: branch headings", function () {
  function fakeElement(tag) {
    return {
      tag, className: "", style: {}, dataset: {}, children: [], offsetHeight: 80,
      set innerHTML(_value) { this.children = []; },
      setAttribute(name, value) {
        if (name === "style") {
          for (const part of value.split(";")) {
            const [key, v] = part.split(":");
            this.style[key] = v;
          }
        }
      },
      appendChild(child) { this.children.push(child); },
      replaceChildren() { this.children = []; },
      getBoundingClientRect: () => ({ height: 0 }),
    };
  }

  test("puts a heading beside the top card of a listed branch only", async function (t) {
    const diagram = fakeElement("div");
    const byId = { "arbor-canvas": fakeElement("div"), "arbor-diagram": diagram };
    globalThis.document = {
      getElementById: (id) => byId[id] || null,
      createElement: fakeElement,
      createElementNS: (_ns, tag) => fakeElement(tag),
      createTextNode: (text) => ({ text }),
      fonts: { ready: Promise.resolve() },
    };
    globalThis.requestAnimationFrame = (fn) => fn();
    t.mock.method(console, "warn", () => {});
    const render = await import("../arbor-render.js");
    render.init();

    const node = (id, slug, x, y) => ({ id, slug, title: slug, x, y });
    render.renderArbor(
      [node(1, "the-logos", 500, 40), node(2, "protoevangelium", 500, 230)],
      [{ source_id: 1, target_id: 2, relationship_type: "root" }],
    );
    await new Promise((resolve) => setImmediate(resolve));

    const headings = diagram.children.filter((el) => el.className === "arbor-branch-heading");
    assert.equal(headings.length, 1);
    assert.equal(headings[0].children[0].text, "Redemptive purpose");
    assert.deepEqual({ ...headings[0].style }, { left: "500px", top: "270px" });
    assert.equal(console.warn.mock.callCount(), 1, "the four absent slugs are reported");
  });

  test("puts the sub-headings in two rows below the whole branch", async function () {
    // Runs after the first test, which installed the fake DOM and called init().
    const diagram = globalThis.document.getElementById("arbor-diagram");
    const render = await import("../arbor-render.js");
    const node = (id, slug, x, y) => ({ id, slug, title: slug, x, y });
    render.renderArbor(
      [node(1, "the-sceptre-of-judah", 2000, 40), node(2, "child", 2000, 200)],
      [
        { source_id: 1, target_id: 1, relationship_type: "root" },
        { source_id: 1, target_id: 2, relationship_type: "leads_to" },
      ],
    );

    const subheadings = diagram.children.filter((el) => el.className === "arbor-branch-subheading");
    assert.equal(subheadings.length, 9);
    // The child card ends at 280, and V_GAP (80) follows it.
    assert.deepEqual(subheadings.map((el) => el.style.top), [
      ...Array(5).fill("360px"), ...Array(4).fill("440px"),
    ]);
    assert.equal(subheadings[2].style.left, "2000px", "the middle of five is under the top card");
    assert.ok(render.getContentBox().maxY >= 520, "the pan limit includes the last row");
  });

  test("draws every unplaced node, under the root or out of its reach", async function () {
    // Runs after the test above, which installed the fake DOM and called init().
    const render = await import("../arbor-render.js");
    const node = (id) => ({ id, slug: `n${id}`, title: `n${id}`, x: null, y: null });
    render.renderArbor(
      [node(1), node(2), node(3), node(4)],
      [
        { source_id: 1, target_id: 2, relationship_type: "root" },
        { source_id: 2, target_id: 3, relationship_type: "supports" },
        { source_id: 4, target_id: 2, relationship_type: "related" },
      ],
    );

    const positions = render.getNodePositions();
    assert.deepEqual([...positions.keys()].sort(), [1, 2, 3, 4]);
    assert.ok(positions.get(2).y > positions.get(1).y);
    assert.ok(positions.get(4).y > positions.get(3).y);
  });
});
