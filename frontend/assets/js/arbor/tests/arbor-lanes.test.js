// Arbor lane layout tests — node:test + node:assert, against the real module.
//
// Run with: node --test frontend/assets/js/arbor/tests/arbor-lanes.test.js

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");

/** A graph from [source, target, type] links, built by the real arbor-data.js. */
async function graph(links) {
  const { buildGraph } = await import("../arbor-data.js");
  const ids = [...new Set(links.flatMap(([s, t]) => [s, t]))];
  const nodes = ids.map((id) => ({ id, title: `n${id}`, slug: `n${id}` }));
  const edges = links.map(([source_id, target_id, relationship_type = "leads_to"]) => ({
    source_id,
    target_id,
    relationship_type,
  }));
  return buildGraph(nodes, edges);
}

describe("arbor-lanes: laneLayout", () => {
  test("stacks the branches, and runs each chain to the right as a lane", async () => {
    const lanes = await import("../arbor-lanes.js");
    const { root, adjacency, nodesById } = await graph([
      [1, 2, "root"],
      [1, 3, "root"],
      [2, 4],
      [4, 5],
      [2, 6],
      [3, 7],
    ]);
    const { positions, branches } = lanes.laneLayout(root, adjacency, nodesById, () => false);

    assert.deepEqual(
      branches.map((b) => [b.headId, b.lanes.map((lane) => lane.cardIds)]),
      [[2, [[4, 5], [6]]], [3, [[7]]]],
    );
    assert.equal(positions.get(1).x, lanes.ROOT_X);
    assert.equal(positions.get(2).x, lanes.HEAD_X);
    assert.equal(positions.get(4).y, positions.get(5).y, "a chain stays on one row");
    assert.ok(positions.get(5).x > positions.get(4).x, "and runs to the right");
    assert.ok(positions.get(6).y > positions.get(4).y, "the next lane is below");
    assert.ok(positions.get(3).y > positions.get(6).y, "the next branch is below the last lane");
  });

  test("puts a fork's other child in a lane just after the one it left", async () => {
    const lanes = await import("../arbor-lanes.js");
    const { root, adjacency, nodesById } = await graph([
      [1, 2, "root"],
      [2, 3],
      [3, 4],
      [3, 5],
      [2, 6],
    ]);
    const { branches } = lanes.laneLayout(root, adjacency, nodesById, () => false);
    assert.deepEqual(branches[0].lanes.map((lane) => lane.cardIds), [[3, 4], [5], [6]]);
  });

  test("wraps a long lane onto a new row and marks the wrapping link", async () => {
    const lanes = await import("../arbor-lanes.js");
    const chain = Array.from({ length: lanes.CARDS_PER_ROW + 2 }, (_, i) => 10 + i);
    const links = [[1, 2, "root"], [2, chain[0]], ...chain.slice(1).map((id, i) => [chain[i], id])];
    const { root, adjacency, nodesById } = await graph(links);
    const { positions, wraps } = lanes.laneLayout(root, adjacency, nodesById, () => true);

    const first = positions.get(chain[0]);
    const wrapped = positions.get(chain[lanes.CARDS_PER_ROW]);
    assert.equal(first.x, lanes.LANE_NAME_X + 250, "a named branch leaves a column for the names");
    assert.equal(wrapped.x, first.x, "the second row starts under the first");
    assert.ok(wrapped.y > first.y);
    assert.deepEqual([...wraps], [`${chain[lanes.CARDS_PER_ROW - 1]}-${chain[lanes.CARDS_PER_ROW]}`]);
  });

  test("gives a card that no link reaches a lane of its own at the end", async () => {
    const lanes = await import("../arbor-lanes.js");
    const { root, adjacency, nodesById } = await graph([[1, 2, "root"], [3, 4]]);
    const { branches, positions } = lanes.laneLayout(root, adjacency, nodesById, () => false);
    assert.deepEqual(branches.at(-1), { headId: null, lanes: [{ cardIds: [3, 4], y: positions.get(3).y }] });
  });
});

describe("arbor-lanes: laneLinkPath", () => {
  test("leaves the right of the source and enters the left of the target", async () => {
    const { laneLinkPath } = await import("../arbor-lanes.js");
    assert.equal(laneLinkPath({ x: 0, y: 0 }, { x: 250, y: 120 }, false), "M 200 40 H 225 V 160 H 250");
  });

  test("draws a wrapping link from the lane's upright line", async () => {
    const { laneLinkPath } = await import("../arbor-lanes.js");
    assert.equal(laneLinkPath({ x: 4000, y: 0 }, { x: 790, y: 120 }, true), "M 765 40 V 160 H 790");
  });
});
