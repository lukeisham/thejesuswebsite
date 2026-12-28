// Evidence toggle tests — node:test + node:assert, with a small fake DOM.

const { test, describe, before, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const { pathToFileURL } = require("node:url");
const path = require("node:path");

let setupEvidenceToggle;
let classes;
let button;

before(async () => {
  const moduleUrl = pathToFileURL(path.join(__dirname, "..", "maps-evidence-toggle.js"));
  ({ setupEvidenceToggle } = await import(moduleUrl.href));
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

describe("setupEvidenceToggle", () => {
  test("a press hides the pins and a second press shows them", () => {
    let changes = 0;
    setupEvidenceToggle({ button, onChange: () => changes++ });

    button.click();
    assert.ok(classes.has("map-pins-off"));
    assert.equal(button.getAttribute("aria-pressed"), "false");

    button.click();
    assert.ok(!classes.has("map-pins-off"));
    assert.equal(button.getAttribute("aria-pressed"), "true");
    assert.equal(changes, 2);
  });

  test("teardown shows the pins and drops the listener", () => {
    const teardown = setupEvidenceToggle({ button, onChange: () => {} });
    button.click();
    teardown();
    button.click();
    assert.ok(!classes.has("map-pins-off"));
  });
});
