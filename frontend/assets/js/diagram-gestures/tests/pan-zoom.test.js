// Pan and zoom controller tests — node:test + node:assert, fake DOM.
// Imports the real pan-zoom.js and drives it with pointer events, the way
// the timeline, arbor and map pages do.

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

// Animation frames run at once, so a scheduled transform is observable.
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
    captured: [],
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
        button: 0,
        pointerId: 1,
        pointerType: "mouse",
        clientX: 0,
        clientY: 0,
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
    setPointerCapture(pointerId) {
      this.captured.push(pointerId);
    },
  };
}

let viewport;
let world;
let controller;
let gestureStarts;

beforeEach(() => {
  viewport = fakeElement();
  world = fakeElement();
  gestureStarts = 0;
  controller = mountPanZoom({
    viewport,
    world,
    getContentBox: () => ({ minX: 0, minY: 0, maxX: 4000, maxY: 1000 }),
    getHomeView: () => ({ x: -500, y: -200, scale: 1 }),
    limits: { minScale: 0.3, maxScale: 3 },
    onGestureStart: () => {
      gestureStarts += 1;
    },
  });
});

describe("drag", () => {
  test("a tap on a control straight after a drag is not swallowed", () => {
    const control = { closest: () => ({}), tagName: "BUTTON" };
    viewport.fire("pointerdown", { clientX: 500, clientY: 300 });
    viewport.fire("pointermove", { clientX: 450, clientY: 300 });
    viewport.fire("pointerup", { clientX: 450, clientY: 300 });
    viewport.fire("pointerdown", { target: control });
    const click = viewport.fire("click", { target: control });
    assert.equal(click.propagationStopped, undefined);
  });

  test("a press whose release happened outside the box does not drag", () => {
    viewport.fire("pointerdown", { clientX: 500, clientY: 2, buttons: 1 });
    viewport.fire("pointermove", { clientX: 500, clientY: 300, buttons: 0 });
    viewport.fire("pointermove", { clientX: 600, clientY: 400, buttons: 0 });
    assert.deepEqual(controller.getView(), { x: -500, y: -200, scale: 1 });
    assert.equal(gestureStarts, 0);
  });

  test("a press under the threshold stays a click", () => {
    viewport.fire("pointerdown", { clientX: 500, clientY: 300 });
    viewport.fire("pointermove", { clientX: 503, clientY: 300 });
    viewport.fire("pointerup", { clientX: 503, clientY: 300 });
    assert.deepEqual(controller.getView(), { x: -500, y: -200, scale: 1 });
    assert.equal(gestureStarts, 0);
    assert.deepEqual(viewport.captured, []);
    const click = viewport.fire("click", { clientX: 503, clientY: 300 });
    assert.equal(click.propagationStopped, undefined);
  });

  test("a drag over the threshold pans and swallows the next click", () => {
    viewport.fire("pointerdown", { clientX: 500, clientY: 300 });
    viewport.fire("pointermove", { clientX: 510, clientY: 300 });
    assert.equal(gestureStarts, 1);
    assert.deepEqual(viewport.captured, [1]);
    assert.equal(
      viewport.classList.contains("diagram-viewport--gesturing"),
      true,
    );
    viewport.fire("pointermove", { clientX: 450, clientY: 260 });
    viewport.fire("pointerup", { clientX: 450, clientY: 260 });
    assert.deepEqual(controller.getView(), { x: -560, y: -240, scale: 1 });
    assert.equal(
      viewport.classList.contains("diagram-viewport--gesturing"),
      false,
    );
    const click = viewport.fire("click", { clientX: 450, clientY: 260 });
    assert.equal(click.propagationStopped, true);
    assert.equal(click.defaultPrevented, true);
    // Only the drag's own click is swallowed.
    const nextClick = viewport.fire("click", { clientX: 450, clientY: 260 });
    assert.equal(nextClick.propagationStopped, undefined);
  });

  test("a finger needs more travel than a mouse", () => {
    viewport.fire("pointerdown", {
      clientX: 500,
      clientY: 300,
      pointerType: "touch",
    });
    viewport.fire("pointermove", {
      clientX: 506,
      clientY: 300,
      pointerType: "touch",
    });
    assert.equal(gestureStarts, 0);
    viewport.fire("pointermove", {
      clientX: 520,
      clientY: 300,
      pointerType: "touch",
    });
    assert.equal(gestureStarts, 1);
    viewport.fire("pointerup", { clientX: 520, clientY: 300 });
  });

  test("a press on a control bar starts no drag", () => {
    const control = { closest: (selector) => selector, tagName: "BUTTON" };
    viewport.fire("pointerdown", { clientX: 500, clientY: 300, target: control });
    viewport.fire("pointermove", { clientX: 400, clientY: 300, target: control });
    viewport.fire("pointerup", { clientX: 400, clientY: 300, target: control });
    assert.deepEqual(controller.getView(), { x: -500, y: -200, scale: 1 });
    assert.equal(gestureStarts, 0);
  });

  test("a far drag is clamped to the content box", () => {
    viewport.fire("pointerdown", { clientX: 500, clientY: 300 });
    viewport.fire("pointermove", { clientX: 510, clientY: 300 });
    viewport.fire("pointermove", { clientX: -100000, clientY: 300 });
    viewport.fire("pointerup", { clientX: -100000, clientY: 300 });
    const view = controller.getView();
    assert.equal((500 - view.x) / view.scale, 4000);
  });

  test("pointercancel ends the gesture", () => {
    viewport.fire("pointerdown", { clientX: 500, clientY: 300 });
    viewport.fire("pointermove", { clientX: 520, clientY: 300 });
    viewport.fire("pointermove", { clientX: 400, clientY: 300 });
    viewport.fire("pointercancel", { clientX: 400, clientY: 300 });
    assert.equal(
      viewport.classList.contains("diagram-viewport--gesturing"),
      false,
    );
    const view = controller.getView();
    viewport.fire("pointermove", { clientX: 300, clientY: 300 });
    assert.deepEqual(controller.getView(), view);
  });
});

describe("pinch", () => {
  test("a second finger pinches about the midpoint", () => {
    viewport.fire("pointerdown", {
      pointerId: 1,
      pointerType: "touch",
      clientX: 400,
      clientY: 300,
    });
    viewport.fire("pointerdown", {
      pointerId: 2,
      pointerType: "touch",
      clientX: 600,
      clientY: 300,
    });
    viewport.fire("pointermove", {
      pointerId: 1,
      pointerType: "touch",
      clientX: 300,
      clientY: 300,
    });
    viewport.fire("pointermove", {
      pointerId: 2,
      pointerType: "touch",
      clientX: 700,
      clientY: 300,
    });
    const view = controller.getView();
    assert.equal(view.scale, 2);
    // The world point under the midpoint (1000, 500) stayed under it.
    assert.equal((500 - view.x) / view.scale, 1000);
    assert.equal((300 - view.y) / view.scale, 500);
  });

  test("lifting one finger does not jump, and the other carries on", () => {
    viewport.fire("pointerdown", {
      pointerId: 1,
      pointerType: "touch",
      clientX: 400,
      clientY: 300,
    });
    viewport.fire("pointerdown", {
      pointerId: 2,
      pointerType: "touch",
      clientX: 600,
      clientY: 300,
    });
    viewport.fire("pointermove", {
      pointerId: 2,
      pointerType: "touch",
      clientX: 700,
      clientY: 300,
    });
    const beforeLift = controller.getView();
    viewport.fire("pointerup", {
      pointerId: 2,
      pointerType: "touch",
      clientX: 700,
      clientY: 300,
    });
    assert.deepEqual(controller.getView(), beforeLift);
    viewport.fire("pointermove", {
      pointerId: 1,
      pointerType: "touch",
      clientX: 350,
      clientY: 280,
    });
    const view = controller.getView();
    assert.equal(view.x, beforeLift.x - 50);
    assert.equal(view.y, beforeLift.y - 20);
    viewport.fire("pointerup", {
      pointerId: 1,
      pointerType: "touch",
      clientX: 350,
      clientY: 280,
    });
  });
});

describe("wheel, buttons and home", () => {
  test("a plain vertical wheel scrolls the page", () => {
    const wheel = viewport.fire("wheel", { deltaY: 120, deltaX: 0 });
    assert.equal(wheel.defaultPrevented, undefined);
    assert.deepEqual(controller.getView(), { x: -500, y: -200, scale: 1 });
  });

  test("ctrl wheel zooms at the pointer", () => {
    const wheel = viewport.fire("wheel", {
      deltaY: -100,
      deltaX: 0,
      ctrlKey: true,
      clientX: 500,
      clientY: 300,
    });
    assert.equal(wheel.defaultPrevented, true);
    const view = controller.getView();
    assert.ok(view.scale > 1);
    assert.ok(Math.abs((500 - view.x) / view.scale - 1000) < 1e-9);
  });

  test("sideways wheel pans", () => {
    viewport.fire("wheel", { deltaX: 60, deltaY: 0 });
    assert.deepEqual(controller.getView(), { x: -560, y: -200, scale: 1 });
  });

  test("zoomBy zooms about the middle of the view", () => {
    controller.zoomBy(2);
    const view = controller.getView();
    assert.equal(view.scale, 2);
    assert.equal((500 - view.x) / view.scale, 1000);
    assert.equal((300 - view.y) / view.scale, 500);
  });

  test("goHome restores the home view", () => {
    controller.setView({ x: -2000, y: -500, scale: 2 });
    controller.goHome();
    assert.deepEqual(controller.getView(), { x: -500, y: -200, scale: 1 });
    assert.match(world.style.transform, /translate\(-500px, -200px\) scale\(1\)/);
  });

  test("a non-finite setView keeps the last good view", () => {
    controller.setView({ x: NaN, y: 0, scale: 1 });
    assert.deepEqual(controller.getView(), { x: -500, y: -200, scale: 1 });
  });
});

describe("a box that changes size", () => {
  let resize;
  let box;
  let inner;
  let panZoom;
  const mount = (width, height) => {
    globalThis.ResizeObserver = class {
      constructor(callback) {
        resize = callback;
      }
      observe() {}
      disconnect() {}
    };
    box = fakeElement(width, height);
    inner = fakeElement();
    panZoom = mountPanZoom({
      viewport: box,
      world: inner,
      getHomeView: () => ({ x: 0, y: 0, scale: 2 }),
    });
    delete globalThis.ResizeObserver;
  };
  const sizeTo = (width, height) => {
    box.clientWidth = width;
    box.clientHeight = height;
    resize();
  };

  test("an untouched view stays the home view", () => {
    mount(1200, 1200);
    sizeTo(900, 900);
    assert.deepEqual(panZoom.getView(), { x: 0, y: 0, scale: 2 });
  });

  test("a moved view keeps its middle", () => {
    mount(1200, 1200);
    panZoom.setView({ x: -100, y: -100, scale: 2 });
    sizeTo(900, 900);
    assert.deepEqual(panZoom.getView(), { x: -250, y: -250, scale: 2 });
  });

  test("writes no transform until the box has a size", () => {
    // A transform on a box with no height clips a lazy image, which then never loads.
    mount(1000, 0);
    assert.equal(inner.style.transform, "");
    sizeTo(1000, 600);
    assert.equal(inner.style.transform, "translate(0px, 0px) scale(2)");
  });
});
