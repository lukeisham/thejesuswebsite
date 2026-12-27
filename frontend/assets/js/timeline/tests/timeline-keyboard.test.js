// Imports the real timeline-input-guards.js, the functions that the dot
// keydown and tooltip handlers in timeline-interactions.js call. The keyboard
// panning tests boot the real timeline-interactions.js, renderer and zoom on a
// small hand-built fake DOM (TEST-8).

const { test, describe, before } = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");
const { pathToFileURL } = require("url");

const MODULE = path.resolve(__dirname, "..", "timeline-input-guards.js");

let isActivationKey;
let isMousePointer;

before(async () => {
  ({ isActivationKey, isMousePointer } = await import(pathToFileURL(MODULE).href));
});

describe("timeline input guards: activation key", () => {
  test("Enter activates", () => assert.equal(isActivationKey("Enter"), true));
  test("Space activates", () => assert.equal(isActivationKey(" "), true));
  test("other keys do not", () => {
    assert.equal(isActivationKey("x"), false);
    assert.equal(isActivationKey("Tab"), false);
    assert.equal(isActivationKey(undefined), false);
  });
});

describe("timeline input guards: tooltip pointer", () => {
  test("a mouse shows the tooltip", () =>
    assert.equal(isMousePointer({ pointerType: "mouse" }), true));
  test("touch and pen do not", () => {
    assert.equal(isMousePointer({ pointerType: "touch" }), false);
    assert.equal(isMousePointer({ pointerType: "pen" }), false);
  });
  test("a compatibility mouse event has no pointerType", () =>
    assert.equal(isMousePointer({}), false));
});

// ── Fake DOM ────────────────────────────────────────────────────────────────

/** Match a selector list of single class names, the only selectors the page code queries with. */
function matchesClass(el, selector) {
  return selector.split(",").some((part) => el.classList.contains(part.trim().replace(/^\./, "")));
}

class FakeElement {
  constructor(tag = "div") {
    this.tagName = tag;
    this.children = [];
    this.parent = null;
    this.className = "";
    this.dataset = {};
    this.attributes = {};
    this.listeners = {};
    this.style = { setProperty() {} };
    this.tabIndex = 0;
    this.hidden = false;
    this.textContent = "";
    this.clientWidth = 1000;
    this.clientHeight = 600;
    this.offsetHeight = 14;
    this.offsetTop = 0;
    this.offsetLeft = 0;
    const names = () => this.className.split(" ").filter(Boolean);
    this.classList = {
      contains: (name) => names().includes(name),
      add: (name) => this.classList.toggle(name, true),
      remove: (name) => this.classList.toggle(name, false),
      toggle: (name, on) => {
        const rest = names().filter((n) => n !== name);
        this.className = (on ? [...rest, name] : rest).join(" ");
      },
    };
  }
  // The drawn world width the gesture controller clamps to is the inner
  // element's inline width; other elements keep a label's width.
  get offsetWidth() {
    const width = parseFloat(this.style.width);
    return Number.isFinite(width) ? width : 40;
  }
  get isConnected() {
    return this === document.body || Boolean(this.parent?.isConnected);
  }
  set innerHTML(_) {
    for (const child of this.children) child.parent = null;
    this.children = [];
  }
  setAttribute(name, value) {
    this.attributes[name] = value;
    if (name === "tabIndex") this.tabIndex = Number(value);
    if (name === "style") {
      for (const rule of value.split(";")) {
        const [key, v] = rule.split(":");
        this.style[key] = v;
      }
    }
  }
  getAttribute(name) {
    return this.attributes[name] ?? null;
  }
  appendChild(child) {
    child.remove?.();
    child.parent = this;
    this.children.push(child);
    return child;
  }
  prepend(child) {
    this.appendChild(child);
    this.children.unshift(this.children.pop());
  }
  append(...children) {
    children.forEach((child) => this.appendChild(child));
  }
  remove() {
    if (!this.parent) return;
    this.parent.children = this.parent.children.filter((c) => c !== this);
    this.parent = null;
  }
  replaceChildren(...children) {
    this.innerHTML = "";
    this.append(...children);
  }
  querySelectorAll(selector) {
    return this.children.flatMap((child) => [
      ...(matchesClass(child, selector) ? [child] : []),
      ...child.querySelectorAll(selector),
    ]);
  }
  querySelector(selector) {
    return this.querySelectorAll(selector)[0] ?? null;
  }
  contains(el) {
    return el === this || this.children.some((child) => child.contains(el));
  }
  closest(selector) {
    if (matchesClass(this, selector)) return this;
    return this.parent?.closest(selector) ?? null;
  }
  matches(selector) {
    return selector === ":focus-visible" && document.activeElement === this;
  }
  addEventListener(type, fn) {
    (this.listeners[type] ??= []).push(fn);
  }
  fire(type, event = {}) {
    const e = { target: this, preventDefault() {}, ...event };
    for (let el = this; el; el = el.parent) {
      for (const fn of el.listeners[type] ?? []) fn(e);
    }
  }
  focus() {
    document.activeElement = this;
    this.fire("focusin");
  }
  getBoundingClientRect() {
    return { left: 0, top: 0, width: 40, height: 14 };
  }
}

/** Events in period order: three at index 1, three at 14 and three at 40. */
const PERIODS = ["OldTestamentLaw", "EarlyLifeChildhood", "PassionSundayResurrection"];
const EVENTS = PERIODS.flatMap((period, p) =>
  [0, 1, 2].map((i) => ({
    id: p * 3 + i + 1,
    slug: `event-${p * 3 + i + 1}`,
    title: "Invented event",
    timeline_period: period,
    timeline_era: "OldTestament",
  })),
);

describe("timeline keyboard panning", () => {
  let container;
  let zoom;

  const dots = () => container.querySelectorAll(".timeline-dot");
  const drawnIds = () => dots().map((dot) => Number(dot.dataset.eventId));

  before(async () => {
    const byId = {};
    const element = (id) => (byId[id] ??= new FakeElement());
    const body = new FakeElement("body");
    globalThis.Element = FakeElement;
    globalThis.document = Object.assign(new FakeElement(), {
      body,
      readyState: "complete",
      activeElement: null,
      createElement: (tag) => new FakeElement(tag),
      createElementNS: (_, tag) => new FakeElement(tag),
      getElementById: (id) => element(id),
    });
    for (const id of ["timeline-container", "timeline-tooltip", "detail-panel"]) {
      body.appendChild(element(id));
    }
    element("detail-panel").hidden = true;
    element("timeline-data").textContent = JSON.stringify(EVENTS);
    globalThis.window = {
      addEventListener() {},
      innerWidth: 1000,
    };
    delete globalThis.ResizeObserver;
    globalThis.requestAnimationFrame = (fn) => {
      fn();
      return 0;
    };
    // The page checks for newer data after first paint; there is none here.
    globalThis.fetch = async () => {
      throw new Error("no network in a test");
    };

    container = element("timeline-container");
    await import(pathToFileURL(path.resolve(__dirname, "..", "timeline-interactions.js")).href);
    zoom = await import(pathToFileURL(path.resolve(__dirname, "..", "timeline-zoom.js")).href);
  });

  test("only the periods near the view are drawn", () => {
    assert.deepEqual(drawnIds(), [1, 2, 3, 4, 5, 6]);
  });

  test("Tab to the last drawn dot pans to it, draws the next period and keeps focus", () => {
    // Tab moves to the next dot in the document, which a redraw may have replaced.
    for (let next = dots()[0]; next; ) {
      next.focus();
      if (next.dataset.eventId === "6") break;
      const all = dots();
      next = all[all.findIndex((d) => d.dataset.eventId === document.activeElement.dataset.eventId) + 1];
    }

    assert.ok(zoom.getPan().x < 0, "the view did not pan");
    assert.ok([7, 8, 9].every((id) => drawnIds().includes(id)), "the next period is not drawn");
    assert.equal(document.activeElement.dataset.eventId, "6");
    assert.ok(document.activeElement.isConnected);
  });

  test("closing the panel moves focus to the container when its dot is no longer drawn", () => {
    zoom.setTransform(0, 0, 1);
    const first = dots()[0];
    document.activeElement = null;
    first.fire("click");
    zoom.setTransform(-4000, 0, 1);
    assert.equal(drawnIds().includes(1), false);

    document.fire("keydown", { key: "Escape" });
    assert.equal(document.activeElement, container);
  });
});
