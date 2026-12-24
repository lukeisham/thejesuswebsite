// Timeline zoom tests — node:test + node:assert.
// Imports the real timeline-zoom.js and mounts it on a hand-built fake
// viewport. The gestures belong to diagram-gestures/pan-zoom.js and are
// tested there; here the buttons, setTransform, the content-box clamp and
// the re-render behaviour are checked. The module keeps its view in module
// state, so each test sets its own start with startAt().

const { test, describe, before, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");
const { pathToFileURL } = require("url");

const MODULE = path.resolve(__dirname, "..", "timeline-zoom.js");

// ── Fake DOM ────────────────────────────────────────────────────────────────

function fakeElement() {
  const listeners = new Map();
  return {
    style: {
      props: {},
      transform: "",
      setProperty(name, value) { this.props[name] = value; },
    },
    classList: { add() {}, remove() {}, contains: () => false },
    children: [],
    className: "",
    innerHTML: "",
    clientWidth: 1000,
    clientHeight: 600,
    offsetTop: 104,
    offsetLeft: 0,
    tabIndex: -1,
    appendChild(child) { this.children.push(child); },
    append(...nodes) { this.children.push(...nodes); },
    replaceChildren(...nodes) { this.children = nodes; },
    setAttribute(name, value) { this[name] = value; },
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
      for (const handler of listeners.get(type) || []) handler(event);
    },
    getBoundingClientRect() {
      return { left: 0, top: 0, right: 1000, bottom: 600, width: 1000, height: 600 };
    },
    setPointerCapture() {},
  };
}

/** A viewport whose world can be replaced, as a render does. The inner
 * element's width is the drawn world width, dense periods and all. */
function fakeViewport(worldWidth = 4500) {
  const viewport = fakeElement();
  viewport.world = fakeElement();
  viewport.world.inner = { offsetWidth: worldWidth };
  viewport.world.querySelector = (selector) =>
    selector === ".timeline-inner" ? viewport.world.inner : null;
  viewport.querySelector = function (selector) {
    return selector === ".timeline-world" ? this.world : null;
  };
  return viewport;
}

/** The footer slot of a timeline page. */
const slot = fakeElement();

function button(label) {
  return slot.children[0].children.find(
    (child) => child["aria-label"] === label,
  );
}

// ── Setup ───────────────────────────────────────────────────────────────────

const transformsSeen = [];
let zoom;
let viewport;

before(async () => {
  globalThis.requestAnimationFrame = (callback) => {
    callback();
    return 1;
  };
  globalThis.cancelAnimationFrame = () => {};
  delete globalThis.ResizeObserver;
  globalThis.document = {
    createElement: fakeElement,
    getElementById: (id) => (id === "diagram-controls-slot" ? slot : null),
  };

  zoom = await import(pathToFileURL(MODULE).href);
  viewport = fakeViewport();
  zoom.mountZoomControls(viewport);
  zoom.onTransformChange((state) => transformsSeen.push(state));
});

beforeEach(() => {
  transformsSeen.length = 0;
});

/** Put the module at a known view, then forget the transform that did it. */
function startAt(scale) {
  zoom.setTransform(0, 0, scale);
  transformsSeen.length = 0;
}

// ── Buttons ─────────────────────────────────────────────────────────────────

describe("timeline zoom: buttons", () => {
  test("Zoom in multiplies the scale by 1.25 about the middle of the view", () => {
    startAt(1.0);
    button("Zoom in").fire("click");
    assert.equal(zoom.getScale(), 1.25);
    // The world point in the middle (500, 300) stayed in the middle.
    const pan = zoom.getPan();
    assert.equal((500 - pan.x) / 1.25, 500);
    assert.equal((300 - pan.y) / 1.25, 300);
    assert.equal(transformsSeen.at(-1).scale, 1.25);
  });

  test("Zoom out divides the scale by 1.25, and stops at SCALE_MIN", () => {
    startAt(0.35);
    button("Zoom out").fire("click");
    assert.equal(zoom.getScale(), zoom.SCALE_MIN);
  });

  test("Zoom in stops at SCALE_MAX", () => {
    startAt(2.5);
    button("Zoom in").fire("click");
    assert.equal(zoom.getScale(), zoom.SCALE_MAX);
  });

  test("Back to start restores the home view", () => {
    zoom.setTransform(-2000, -100, 2);
    button("Back to start").fire("click");
    assert.equal(zoom.getScale(), 1);
    assert.deepEqual(zoom.getPan(), { x: 0, y: 0 });
  });

  test("Back to start restores the view that setHomeView names", () => {
    zoom.setHomeView(() => ({ x: -700, y: 0, scale: 1 }));
    try {
      startAt(2);
      button("Back to start").fire("click");
      assert.equal(zoom.getScale(), 1);
      assert.deepEqual(zoom.getPan(), { x: -700, y: 0 });
    } finally {
      zoom.setHomeView(() => null);
    }
  });

  test("publishes the scale as --timeline-zoom-scale for the line-stability CSS", () => {
    startAt(1.0);
    button("Zoom in").fire("click");
    assert.equal(viewport.world.style.props["--timeline-zoom-scale"], "1.25");
    assert.match(viewport.world.style.transform, /scale\(1\.25\)$/);
  });
});

// ── setTransform ────────────────────────────────────────────────────────────

describe("timeline zoom: setTransform", () => {
  test("clamps the scale to the limits", () => {
    zoom.setTransform(0, 0, 10);
    assert.equal(zoom.getScale(), zoom.SCALE_MAX);
    zoom.setTransform(0, 0, 0.01);
    assert.equal(zoom.getScale(), zoom.SCALE_MIN);
  });

  test("keeps the middle of the view on the 4500 px world", () => {
    zoom.setTransform(-100000, 0, 1);
    // Centre world x = 500 - panX, clamped to the world's right edge.
    assert.deepEqual(zoom.getPan(), { x: 500 - 4500, y: 0 });
    zoom.setTransform(100000, 0, 1);
    assert.deepEqual(zoom.getPan(), { x: 500, y: 0 });
  });

  test("reaches the far end of a world that dense periods made wider", () => {
    const wide = fakeViewport(20000);
    zoom.mountZoomControls(wide);
    try {
      zoom.setTransform(-15000, 0, 1);
      assert.deepEqual(zoom.getPan(), { x: -15000, y: 0 });
    } finally {
      zoom.mountZoomControls(viewport);
    }
  });

  test("ignores a non-finite value and warns", () => {
    startAt(1.0);
    const before = zoom.getPan();
    const warnings = [];
    const originalWarn = console.warn;
    console.warn = (...args) => warnings.push(args);
    try {
      zoom.setTransform(Number.NaN, 0, 2);
    } finally {
      console.warn = originalWarn;
    }
    assert.equal(zoom.getScale(), 1.0);
    assert.deepEqual(zoom.getPan(), before);
    assert.equal(warnings.length, 1);
  });
});

// ── Re-render keeps the view ────────────────────────────────────────────────
// timeline-render.js builds a new .timeline-world on every render and calls
// mountZoomControls again. The new world must get the current view.

describe("timeline zoom: a re-render keeps the view", () => {
  test("the new world element gets the view that the buttons already use", () => {
    const rendered = fakeViewport();
    startAt(1.0);
    zoom.mountZoomControls(rendered);
    button("Zoom in").fire("click");
    assert.match(rendered.world.style.transform, /scale\(1\.25\)/);
    const panBefore = zoom.getPan();

    // A render replaces the world; the controls stay in the footer.
    rendered.world = fakeElement();
    rendered.world.inner = { offsetWidth: 4500 };
    rendered.world.querySelector = () => rendered.world.inner;
    zoom.mountZoomControls(rendered);
    assert.equal(slot.children.length, 1, "a second mount leaves one toolbar");

    assert.match(rendered.world.style.transform, /scale\(1\.25\)/);
    assert.equal(rendered.world.style.props["--timeline-zoom-scale"], "1.25");
    assert.deepEqual(zoom.getPan(), panBefore);
    zoom.mountZoomControls(viewport);
  });
});

// ── Parables box midway ─────────────────────────────────────────────────────
// Sizes as the stylesheet draws them: caption strip bottom at 92, world at
// 104, box 84px tall at 8, spine centred on 140.

describe("timeline zoom: the Parables box stays midway", () => {
  test("the gaps above and below the box are equal at each zoom", () => {
    const page = fakeViewport();
    const band = { offsetTop: 72, offsetHeight: 20 };
    const parts = {
      ".timeline-inner": page.world.inner,
      ".timeline-parables": { offsetTop: 8, offsetHeight: 84 },
      ".timeline-spine": { offsetTop: 140, offsetHeight: 2 },
    };
    page.world.querySelector = (selector) => parts[selector] ?? null;
    page.querySelector = (selector) =>
      selector === ".timeline-world" ? page.world : selector === ".timeline-period-band" ? band : null;

    zoom.mountZoomControls(page);
    try {
      button("Back to start").fire("click");
      for (const label of [null, "Zoom out", "Zoom out", "Zoom out", "Zoom out", "Zoom out", "Zoom in"]) {
        if (label) button(label).fire("click");
        const s = zoom.getScale();
        const top = page.world.offsetTop + zoom.getPan().y;
        const above = top + 8 * s - 92;
        const below = top + 139 * s - (top + 92 * s);
        assert.ok(Math.abs(above - below) < 0.001, `at scale ${s}: ${above} above, ${below} below`);
      }
    } finally {
      zoom.mountZoomControls(viewport);
    }
  });
});
