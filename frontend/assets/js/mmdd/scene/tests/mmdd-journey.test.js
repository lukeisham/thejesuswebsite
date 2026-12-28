// Smoke test of mmdd-journey.js.

import { test } from "node:test";
import assert from "node:assert/strict";
import { createJourney } from "../mmdd-journey.js";

const link = (source_id, target_id, relationship_type = "supports") => ({ source_id, target_id, relationship_type });

test("a fork offers each child, and Back retraces the steps through a loop", () => {
  const journey = createJourney();
  journey.addLinks([link(1, 2), link(1, 3, "related"), link(2, 1)]);
  journey.start(1);
  assert.deepEqual(journey.choices().map((c) => c.id), [2, 3]);
  journey.go(2);
  assert.deepEqual(journey.choices(), [{ id: 1, type: "supports", seen: true }]);
  journey.go(1);
  assert.equal(journey.back(), 2);
  assert.equal(journey.back(), 1);
  assert.equal(journey.back(), null);
});

test("a record opened in the middle offers its parents", () => {
  const journey = createJourney();
  journey.addLinks([link(1, 2)]);
  journey.start(2);
  assert.equal(journey.canGoBack(), false);
  assert.deepEqual(journey.parents().map((p) => p.id), [1]);
});
