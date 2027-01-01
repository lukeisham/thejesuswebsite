// Following a marker: a click lights what shares its name, a click elsewhere
// clears, and a drawing with no marks is left alone.

import { test } from "node:test";
import assert from "node:assert/strict";
import { setupSelect } from "../diagram-select.js";

const classes = () => {
  const on = new Set();
  return { toggle: (name, shown) => (shown ? on.add(name) : on.delete(name)), contains: (name) => on.has(name) };
};
const marked = (marks) => {
  const element = { classList: classes(), getAttribute: () => marks };
  element.closest = () => element;
  return element;
};

test("a click lights the parts that share a name, and a click elsewhere clears", () => {
  const parts = [marked("one"), marked("one two"), marked("three")];
  const listeners = {};
  const svg = { classList: classes(), querySelectorAll: () => parts, addEventListener: (type, listener) => (listeners[type] = listener) };
  globalThis.document = { addEventListener: () => {} };
  setupSelect(svg);

  listeners.click({ target: parts[0] });
  assert.ok(svg.classList.contains("is-picking"));
  assert.deepEqual(parts.map((part) => part.classList.contains("is-lit")), [true, true, false]);

  listeners.click({ target: { closest: () => null } });
  assert.ok(!svg.classList.contains("is-picking"));
});

test("a drawing with no marks adds no listener", () => {
  let added = 0;
  setupSelect({ querySelectorAll: () => [], addEventListener: () => (added += 1) });
  assert.equal(added, 0);
});
