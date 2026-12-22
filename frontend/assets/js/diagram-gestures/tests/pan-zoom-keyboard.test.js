// Pan and zoom keyboard tests — node:test + node:assert, fake DOM.
// Keys work when the focus is in the diagram or on its footer controls: the
// controller listens on both, and a key with Ctrl or Cmd is left to the
// browser.

const { test, describe, before, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");
const { pathToFileURL } = require("url");

let mountPanZoom;
before(async () => {
  ({ mountPanZoom } = await import(
    pathToFileURL(path.resolve(__dirname, "..", "pan-zoom.js")).href
  ));
});

globalThis.requestAnimationFrame = (callback) => {
  callback();
  return 1;
};
globalThis.cancelAnimationFrame = () => {};
delete globalThis.ResizeObserver;

function fakeElement(width = 1000, height = 600) {
  const listeners = new Map();
  const classes = new Set();
  return {
    clientWidth: width,
    clientHeight: height,
    tabIndex: -1,
    style: {},
    classList: {
      add: (name) => classes.add(name),
      remove: (name) => classes.delete(name),
      contains: (name) => classes.has(name),
    },
    addEventListener(type, handler) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(handler);
    },
    removeEventListener(type, handler) {
      const list = listeners.get(type) || [];
      const index = list.indexOf(handler);
      if (index >= 0) list.splice(index, 1);
    },
    fire(type, event = {}) {
      const full = {
        target: { closest: () => null, tagName: "DIV" },
        preventDefault() {
          this.defaultPrevented = true;
        },
        stopPropagation() {
          this.propagationStopped = true;
        },
        ...event,
      };
      for (const handler of listeners.get(type) || []) handler(full);
      return full;
    },
    getBoundingClientRect() {
      return { left: 0, top: 0, right: width, bottom: height, width, height };
    },
    setPointerCapture() {},
  };
}

let viewport;
let controller;

beforeEach(() => {
  viewport = fakeElement();
  controller = mountPanZoom({
    viewport,
    world: fakeElement(),
    getContentBox: () => ({ minX: 0, minY: 0, maxX: 4000, maxY: 1000 }),
    getHomeView: () => ({ x: -500, y: -200, scale: 1 }),
    limits: { minScale: 0.3, maxScale: 3 },
  });
});

describe("arrow keys", () => {
  test("pan the view in the direction of the arrow", () => {
    viewport.fire("keydown", { key: "ArrowRight" });
    assert.equal(controller.getView().x, -580);
    viewport.fire("keydown", { key: "ArrowLeft" });
    assert.equal(controller.getView().x, -500);
    viewport.fire("keydown", { key: "ArrowDown" });
    assert.equal(controller.getView().y, -280);
    viewport.fire("keydown", { key: "ArrowUp" });
    assert.equal(controller.getView().y, -200);
  });

  test("a handled key does not scroll the page", () => {
    const event = viewport.fire("keydown", { key: "ArrowRight" });
    assert.equal(event.defaultPrevented, true);
  });
});

describe("zoom and home keys", () => {
  test("+ and - zoom about the middle of the view", () => {
    viewport.fire("keydown", { key: "+" });
    let view = controller.getView();
    assert.equal(view.scale, 1.25);
    assert.equal((500 - view.x) / view.scale, 1000);
    viewport.fire("keydown", { key: "-" });
    view = controller.getView();
    assert.equal(view.scale, 1);
    assert.deepEqual(view, { x: -500, y: -200, scale: 1 });
  });

  test("0 and Home go back to the start", () => {
    controller.setView({ x: -2000, y: -500, scale: 2 });
    viewport.fire("keydown", { key: "0" });
    assert.deepEqual(controller.getView(), { x: -500, y: -200, scale: 1 });
    controller.setView({ x: -2000, y: -500, scale: 2 });
    viewport.fire("keydown", { key: "Home" });
    assert.deepEqual(controller.getView(), { x: -500, y: -200, scale: 1 });
  });
});

describe("keys on the footer controls", () => {
  test("+ and - zoom, until destroy removes the listener", () => {
    const controls = fakeElement();
    const panZoom = mountPanZoom({
      viewport: fakeElement(),
      world: fakeElement(),
      controls,
    });
    controls.fire("keydown", { key: "+" });
    assert.equal(panZoom.getView().scale, 1.25);
    controls.fire("keydown", { key: "-" });
    assert.equal(panZoom.getView().scale, 1);
    panZoom.destroy();
    controls.fire("keydown", { key: "+" });
    assert.equal(panZoom.getView().scale, 1);
  });
});

describe("keys left alone", () => {
  test("a key with Ctrl or Cmd is left to the browser", () => {
    for (const modifier of [{ ctrlKey: true }, { metaKey: true }]) {
      const event = viewport.fire("keydown", { key: "+", ...modifier });
      assert.equal(event.defaultPrevented, undefined);
      assert.deepEqual(controller.getView(), { x: -500, y: -200, scale: 1 });
    }
  });

  test("typing in a field is not a diagram key", () => {
    const event = viewport.fire("keydown", {
      key: "ArrowRight",
      target: { closest: () => null, tagName: "INPUT" },
    });
    assert.equal(event.defaultPrevented, undefined);
    assert.deepEqual(controller.getView(), { x: -500, y: -200, scale: 1 });
  });

  test("an unhandled key does nothing", () => {
    const event = viewport.fire("keydown", { key: "a" });
    assert.equal(event.defaultPrevented, undefined);
  });
});
