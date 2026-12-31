// diagram-layers.js against a fake toolbar and drawing.

import { test } from "node:test";
import assert from "node:assert/strict";
import { setupLayerSwitch } from "../diagram-layers.js";

function fakeElement(attributes) {
  return {
    getAttribute: (name) => attributes[name] ?? null,
    setAttribute: (name, value) => (attributes[name] = value),
    removeAttribute: (name) => delete attributes[name],
  };
}

test("a layer button hides its groups, then shows them", () => {
  const group = fakeElement({});
  const button = fakeElement({ "data-layer-toggle": "explain", "aria-pressed": "true" });
  let click;
  const tools = { addEventListener: (type, listener) => (click = listener) };
  setupLayerSwitch(tools, { querySelectorAll: () => [group] });
  const press = () => click({ target: { closest: () => button } });

  press();
  assert.equal(group.getAttribute("display"), "none");
  assert.equal(button.getAttribute("aria-pressed"), "false");
  press();
  assert.equal(group.getAttribute("display"), null);
});

test("a click beside the buttons changes nothing", () => {
  let click;
  setupLayerSwitch({ addEventListener: (type, listener) => (click = listener) }, {});
  click({ target: { closest: () => null } });
});
