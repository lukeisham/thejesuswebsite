// The label layout of diagram-views.js, and the label points it reads.

import { test } from "node:test";
import assert from "node:assert/strict";
import { layoutLabels } from "../diagram-views.js";
import { VIEW_POINTS } from "../jerusalem-labels.js";

test("labels split into two columns and do not overlap", () => {
  for (const [view, points] of Object.entries(VIEW_POINTS)) {
    const labels = layoutLabels(points);
    assert.equal(labels.length, 29, view);
    for (const side of ["left", "right"]) {
      const ys = labels.filter((label) => label.side === side).map((label) => label.labelY).sort((a, b) => a - b);
      assert.ok(ys.length >= 14, view);
      assert.ok(ys.every((y, i) => i === 0 || y - ys[i - 1] >= 78), `${view} ${side}`);
    }
  }
});
