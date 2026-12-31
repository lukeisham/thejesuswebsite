// diagram-copy-image.js against a fake drawing.

import { test } from "node:test";
import assert from "node:assert/strict";
import { standaloneCopy } from "../diagram-copy-image.js";

function fakeElement(display, children = []) {
  const element = {
    display,
    attributes: {},
    styles: {},
    removed: false,
    children,
    querySelectorAll: () => element.children,
    closest: () => null,
    remove: () => (element.removed = true),
    setAttribute: (name, value) => (element.attributes[name] = value),
    cloneNode: () => fakeElement(display, element.children.map((child) => child.cloneNode())),
  };
  element.style = { setProperty: (name, value) => (element.styles[name] = value) };
  return element;
}

globalThis.window = {
  getComputedStyle: (element) => ({ display: element.display, getPropertyValue: (name) => `computed-${name}` }),
};

test("the copy takes the panel, the computed styles, and no hidden layer", () => {
  const svg = fakeElement("inline", [fakeElement("inline"), fakeElement("none")]);
  const copy = standaloneCopy(svg, "0 10 100 50");
  assert.deepEqual(copy.attributes, { viewBox: "0 10 100 50", width: "200", height: "100" });
  assert.equal(copy.children[0].styles.fill, "computed-fill");
  assert.equal(copy.children[1].removed, true);
});
