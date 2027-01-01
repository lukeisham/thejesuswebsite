// The highlight sequence: the count follows each step to the end and back to the
// whole drawing, and no steps means no controls.

import { test } from "node:test";
import assert from "node:assert/strict";
import { setupSequence } from "../diagram-sequence.js";

function node(tag) {
  const classes = new Set();
  return {
    tag,
    children: [],
    attributes: {},
    listeners: {},
    textContent: "",
    classList: {
      add: (name) => classes.add(name),
      remove: (name) => classes.delete(name),
      toggle: (name, on) => (on ? classes.add(name) : classes.delete(name)),
      contains: (name) => classes.has(name),
    },
    setAttribute(name, value) { this.attributes[name] = value; },
    getAttribute(name) { return this.attributes[name] ?? null; },
    append(...nodes) { this.children.push(...nodes); },
    replaceChildren(...nodes) { this.children = nodes; },
    addEventListener(type, listener) { this.listeners[type] = listener; },
    closest: () => null,
    removeAttribute(name) { delete this.attributes[name]; },
    querySelectorAll: () => [],
    querySelector: () => null,
    getBBox: () => ({ x: 0, y: 0, width: 0, height: 0 }),
  };
}

function page() {
  const bars = [];
  const viewport = { before: (bar) => bars.push(bar) };
  const svg = Object.assign(node("svg"), { closest: () => viewport });
  globalThis.document = { createElement: node, createElementNS: (namespace, tag) => node(tag) };
  return { svg, bars };
}

const byClass = (root, name) =>
  [root, ...root.children.flatMap((child) => child.children)].concat(root.children)
    .find((item) => item.className?.includes(name));

test("Next walks every step, then returns to the whole drawing", () => {
  const { svg, bars } = page();
  const steps = [node("g"), node("g")];
  steps[0].setAttribute("aria-label", "Invented first");
  setupSequence(svg, steps);
  const next = byClass(bars[0], "diagram-sequence__next");
  const count = byClass(bars[0], "diagram-sequence__count").children[0];
  const caption = byClass(bars[0], "diagram-sequence__caption");
  const seen = [count.textContent];
  next.listeners.click();
  assert.equal(caption.textContent, "Invented first");
  assert.ok(steps[0].classList.contains("is-current"));
  seen.push(count.textContent);
  next.listeners.click();
  seen.push(count.textContent);
  next.listeners.click();
  seen.push(count.textContent);
  assert.deepEqual(seen, ["0 / 2", "1 / 2", "2 / 2", "0 / 2"]);
  assert.ok(!steps[1].classList.contains("is-current"));
});

test("a step of the page's own is drawn only while it is current", () => {
  const { svg, bars } = page();
  const steps = [node("g"), node("g")];
  steps.forEach((step, index) => step.setAttribute("data-step", String(index + 1)));
  const rest = node("g");
  svg.querySelectorAll = () => [rest];
  setupSequence(svg, steps);
  const shown = () => [rest, ...steps].map((element) => element.getAttribute("display") !== "none");
  assert.deepEqual(shown(), [true, false, false]);
  byClass(bars[0], "diagram-sequence__next").listeners.click();
  assert.deepEqual(shown(), [false, true, false]);
});

test("a diagram with no steps gets no controls", () => {
  const { svg, bars } = page();
  setupSequence(svg, []);
  assert.equal(bars.length, 0);
});
