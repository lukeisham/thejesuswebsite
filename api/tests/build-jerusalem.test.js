// The Jerusalem view builder: api/scripts/diagrams/build-jerusalem.js.

const { test } = require("node:test");
const assert = require("node:assert/strict");
const { buildView, WIDTH, HEIGHT } = require("../scripts/diagrams/build-jerusalem");

test("a view is an SVG with a point inside it for each place", () => {
  const { svg, points } = buildView("south", "enclosed");
  assert.ok(svg.startsWith("<svg ") && svg.endsWith("</svg>\n"));
  assert.equal(points.length, 29);
  assert.ok(points.every(([x, y]) => x > 0 && x < WIDTH && y > 0 && y < HEIGHT));
});

test("only a cutaway shows the tunnel", () => {
  assert.ok(buildView("south", "cutaway").svg.includes('class="tunnel"'));
  assert.ok(!buildView("south", "enclosed").svg.includes('class="tunnel"'));
});
