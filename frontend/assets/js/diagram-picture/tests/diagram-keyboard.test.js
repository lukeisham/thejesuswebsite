// The keyboard actions of the diagram labels: focus opens one, Escape closes it.

import { test } from "node:test";
import assert from "node:assert/strict";
import { setupDiagramLabels } from "../diagram-tooltip.js";

function fakeTarget(extra = {}) {
  const listeners = {};
  return {
    listeners,
    addEventListener: (type, listener) => (listeners[type] = listener),
    ...extra,
  };
}

test("focus opens the label of an element, and Escape closes it first", () => {
  const label = { style: {}, offsetWidth: 100, offsetHeight: 20, hidden: false };
  globalThis.document = fakeTarget({ createElement: () => label, body: { append: () => {} } });
  globalThis.window = fakeTarget({ innerWidth: 800 });
  const element = {
    getAttribute: () => "fixed-1",
    setAttribute: () => {},
    getBoundingClientRect: () => ({ left: 10, top: 100, bottom: 120 }),
  };
  element.closest = () => element;
  const svg = fakeTarget({ querySelectorAll: () => [element] });
  const item = { getAttribute: () => "fixed-1", textContent: "Invented  words" };
  setupDiagramLabels(svg, { querySelectorAll: () => [item] });

  svg.listeners.focusin({ target: element });
  assert.equal(label.hidden, false);
  assert.equal(label.textContent, "Invented words");

  let stopped = 0;
  const escape = { key: "Escape", preventDefault: () => {}, stopImmediatePropagation: () => stopped++ };
  document.listeners.keydown(escape);
  assert.equal(label.hidden, true);
  assert.equal(stopped, 1);
  // With no label open, Escape goes on to the full-screen view.
  document.listeners.keydown(escape);
  assert.equal(stopped, 1);
});
