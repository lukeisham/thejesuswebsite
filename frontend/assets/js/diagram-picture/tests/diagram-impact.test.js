// The year column and the impact glow: a right-click lights the part's years and
// says why, a click on a year lights and then clears its column.

import { test } from "node:test";
import assert from "node:assert/strict";
import { setupImpact } from "../diagram-impact.js";

function node(attributes = {}) {
  return {
    attributes,
    childNodes: [],
    listeners: {},
    textContent: "",
    setAttribute(name, value) { this.attributes[name] = value; },
    getAttribute(name) { return this.attributes[name] ?? null; },
    append(...nodes) { this.childNodes.push(...nodes); },
    replaceChildren(...nodes) { this.childNodes = nodes; },
    addEventListener(type, listener) { this.listeners[type] = listener; },
    closest(selector) { return selector.slice(1, -1) in this.attributes ? this : null; },
    getBBox: () => ({ x: 0, y: 0, width: 0, height: 0 }),
  };
}

test("a right-click lights the years, and a year click toggles its column", () => {
  const captions = [];
  const svg = node({ "data-impact-area": "10 20" });
  svg.closest = () => ({ before: (caption) => captions.push(caption) });
  svg.querySelector = () => true;
  svg.contains = () => true;
  globalThis.document = {
    createElement: () => node(),
    createElementNS: () => node(),
    addEventListener: () => {},
    elementsFromPoint: () => [],
    querySelector: () => ({ textContent: "Invented reason" }),
  };
  setupImpact(svg);
  const [column, impact] = svg.childNodes;

  let prevented = false;
  const part = node({ "data-impact": "100 140;200 210", "data-impact-note": "impact-invented" });
  svg.listeners.contextmenu({ target: part, preventDefault: () => (prevented = true) });
  assert.ok(prevented);
  assert.deepEqual(impact.childNodes.map((glow) => glow.attributes.width), ["40", "10"]);
  assert.equal(captions[0].textContent, "Invented reason");

  const year = node({ "data-column": "300 24 175 1000" });
  svg.listeners.click({ target: year });
  assert.equal(column.childNodes[0].attributes.x, "300");
  const other = node({ "data-column": "400 24 175 1000" });
  svg.listeners.click({ target: other });
  assert.equal(column.childNodes.length, 2);
  svg.listeners.click({ target: other });
  svg.listeners.click({ target: year });
  assert.equal(column.childNodes.length, 0);

  prevented = false;
  svg.listeners.contextmenu({ target: node(), preventDefault: () => (prevented = true) });
  assert.ok(!prevented);
});
