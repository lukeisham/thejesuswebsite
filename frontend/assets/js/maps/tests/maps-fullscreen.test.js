// Full-screen map tests — node:test + node:assert, with a fake DOM (TEST-8).

const { test, describe, before, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const { pathToFileURL } = require("node:url");
const path = require("node:path");

let setupFullscreen;

before(async () => {
  const moduleUrl = pathToFileURL(path.join(__dirname, "..", "maps-fullscreen.js"));
  ({ setupFullscreen } = await import(moduleUrl.href));
});

function fakeTarget() {
  const listeners = {};
  const attributes = {};
  return {
    attributes,
    setAttribute: (name, value) => (attributes[name] = value),
    addEventListener: (type, fn) => (listeners[type] = fn),
    removeEventListener: (type) => delete listeners[type],
    fire: (type, event = {}) =>
      listeners[type]?.({ preventDefault() {}, stopPropagation() {}, ...event }),
  };
}

describe("setupFullscreen", () => {
  let classes;
  let button;
  let changes;
  let teardown;
  let image;
  let aspect;

  beforeEach(() => {
    classes = new Set();
    button = fakeTarget();
    changes = [];
    aspect = null;
    image = Object.assign(fakeTarget(), { naturalWidth: 700, naturalHeight: 1000 });
    globalThis.window = {};
    globalThis.document = Object.assign(fakeTarget(), {
      body: {
        style: { setProperty: (_name, value) => (aspect = value) },
        classList: { toggle: (name, on) => (on ? classes.add(name) : classes.delete(name)) },
      },
    });
    teardown = setupFullscreen({
      button,
      image,
      onChange: (active) => changes.push(active),
    });
  });

  test("the button turns full screen on and off", () => {
    button.fire("click");
    assert.ok(classes.has("map-fullscreen"));
    assert.equal(button.attributes["aria-pressed"], "true");
    button.fire("click");
    assert.equal(classes.size, 0);
    assert.deepEqual(changes, [true, false]);
  });

  test("Escape leaves full screen, and does nothing outside it", () => {
    document.fire("keydown", { key: "Escape" });
    assert.deepEqual(changes, []);
    button.fire("click");
    let stopped = false;
    document.fire("keydown", { key: "Escape", stopPropagation: () => (stopped = true) });
    assert.equal(classes.size, 0);
    assert.ok(stopped, "the sidebar's Escape listener must not hear this press");
  });

  test("a picture that loads after the press is measured and placed again", () => {
    image.naturalWidth = 0;
    button.fire("click");
    assert.equal(aspect, null);
    image.naturalWidth = 700;
    image.fire("load");
    assert.equal(aspect, "0.7");
    assert.deepEqual(changes, [true, true]);
  });

  test("teardown leaves full screen", () => {
    button.fire("click");
    teardown();
    assert.equal(classes.size, 0);
  });
});
