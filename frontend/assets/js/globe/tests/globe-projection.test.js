import { test } from "node:test";
import assert from "node:assert/strict";
import { areaPath, CENTRE, circleRing, linePath, projector, RADIUS, screenPoint } from "../globe-projection.js";

const points = (path) => path.split(/[MLZ]/).filter(Boolean).map((p) => p.split(" ").map(Number));

test("the viewed place is at the centre and its opposite is on the far side", () => {
  const project = projector(20, 40);
  assert.deepEqual(screenPoint(project(20, 40)).map(Math.round), [CENTRE, CENTRE]);
  assert.ok(project(-20, -140)[2] < 0);
});

test("a ring is cut at the horizon and closed along the rim", () => {
  const ring = [[60, -10], [120, -10], [120, 10], [60, 10]];
  const path = areaPath([ring], projector(0, 0));
  assert.equal(path.match(/M/g).length, 1);
  const xs = points(path).map(([x]) => x);
  assert.ok(Math.min(...xs) > CENTRE && Math.max(...xs) <= CENTRE + RADIUS + 0.1, "stays on the near right side");
});

test("a ring or line on the far side draws nothing", () => {
  const project = projector(0, 0);
  assert.equal(areaPath([[[170, 0], [175, 0], [175, 5]]], project), "");
  assert.equal(linePath([[0, 170], [0, 180]], project), "");
});

test("a circle across the date line runs counterclockwise", () => {
  const ring = circleRing(-17.5, -178, 900);
  const area = ring.reduce((sum, [x, y], i) => sum + ring.at(i - 1)[0] * y - x * ring.at(i - 1)[1], 0);
  assert.ok(area > 0);
  assert.ok(ring.every(([lng]) => Math.abs(lng + 178) < 10), "longitudes do not jump at 180");
});

// Every view a reader can drag to. A ring closed the wrong way round the rim
// fills nearly the whole disc, far more than the share that land ever covers.
test("no view angle fills the disc with land", async () => {
  const { LAND } = await import("../land.js");
  const discArea = Math.PI * RADIUS ** 2;
  const area = (path) => path.split("Z").filter(Boolean).reduce((sum, ring) => {
    const p = points(ring);
    return sum + p.reduce((s, [x, y], i) => s + p.at(i - 1)[0] * y - x * p.at(i - 1)[1], 0) / 2;
  }, 0);
  for (let lat = -80; lat <= 80; lat += 5)
    for (let lng = -180; lng < 180; lng += 3)
      for (const ring of LAND) {
        const share = Math.abs(area(areaPath([ring], projector(lat, lng)))) / discArea;
        assert.ok(share < 0.75, `ring at ${ring[0]} seen from ${lat},${lng} covers ${share.toFixed(2)}`);
      }
});
