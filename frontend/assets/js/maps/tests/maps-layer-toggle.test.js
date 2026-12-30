// Layer toggle tests — node:test + node:assert, with a small fake DOM.

const { test, describe, before, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const { pathToFileURL } = require("node:url");
const path = require("node:path");

let setupLayerToggle;
let classes;
let button;

before(async () => {
  const moduleUrl = pathToFileURL(path.join(__dirname, "..", "maps-layer-toggle.js"));
  ({ setupLayerToggle } = await import(moduleUrl.href));
});

beforeEach(() => {
  classes = new Set();
  global.document = {
    body: {
      classList: { toggle: (name, on) => (on ? classes.add(name) : classes.delete(name)) },
    },
  };
  const attributes = { "aria-pressed": "true" };
  const listeners = {};
  button = {
    setAttribute: (name, value) => (attributes[name] = value),
    getAttribute: (name) => attributes[name],
    addEventListener: (type, handler) => (listeners[type] = handler),
    removeEventListener: (type) => delete listeners[type],
    click: () => listeners.click?.(),
  };
});

describe("setupLayerToggle", () => {
  test("a press hides the layer and a second press shows it", () => {
    let changes = 0;
    setupLayerToggle({ button, hiddenClass: "map-pins-off", onChange: () => changes++ });

    button.click();
    assert.ok(classes.has("map-pins-off"));
    assert.equal(button.getAttribute("aria-pressed"), "false");

    button.click();
    assert.ok(!classes.has("map-pins-off"));
    assert.equal(button.getAttribute("aria-pressed"), "true");
    assert.equal(changes, 2);
  });

  test("teardown shows the layer and drops the listener", () => {
    const teardown = setupLayerToggle({ button, hiddenClass: "map-pins-off", onChange: () => {} });
    button.click();
    teardown();
    button.click();
    assert.ok(!classes.has("map-pins-off"));
  });
});
