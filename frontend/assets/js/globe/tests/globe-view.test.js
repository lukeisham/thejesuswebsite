import { test } from "node:test";
import assert from "node:assert/strict";
import { mountGlobe } from "../globe-view.js";

// Only what globe-view.js calls on a node.
function fakeNode() {
  const listeners = {};
  return {
    attributes: {},
    children: [],
    clientWidth: 260,
    listeners,
    append(child) { this.children.push(child); },
    setAttribute(name, value) { this.attributes[name] = String(value); },
    addEventListener(type, handler) { listeners[type] = handler; },
    setPointerCapture() {},
  };
}
globalThis.document = { createElementNS: fakeNode };
// Frames wait here until a test draws them.
const frames = [];
globalThis.requestAnimationFrame = (frame) => frames.push(frame);
const drawFrames = () => frames.splice(0).forEach((frame) => frame());

function mount(place) {
  const holder = fakeNode();
  mountGlobe(holder, { label: "A place.", ...place });
  const find = (name) => holder.children[0].children.find((n) => n.attributes.class === name);
  return { holder, find };
}

test("it mounts with the land, the Jerusalem diamond and then the event mark", () => {
  const { holder, find } = mount({ lat: 30, lng: 35, radiusKm: null });
  assert.equal(holder.tabIndex, 0);
  assert.ok(find("globe__land").attributes.d.startsWith("M"));
  assert.ok(find("globe__city").attributes.d.startsWith("M"));
  const order = holder.children[0].children.map((n) => n.attributes.class);
  assert.ok(order.indexOf("globe__city") < order.indexOf("globe__dot"));
  assert.equal(find("globe__area"), undefined);
});

test("a region is shaded and has no dot", () => {
  const { find } = mount({ lat: -17.5, lng: -175.5, radiusKm: 900 });
  assert.ok(find("globe__area").attributes.d.startsWith("M"));
  assert.equal(find("globe__dot"), undefined);
  assert.equal(find("globe__city").attributes.d, "", "Jerusalem is on the far side of Tonga");
});

test("an arrow key and a drag turn it, and a finger's vertical movement does not", () => {
  const { holder, find } = mount({ lat: 0, lng: 0, radiusKm: null });
  const dot = () => [find("globe__dot").attributes.cx, find("globe__dot").attributes.cy].map(Number);
  let prevented = false;
  holder.listeners.keydown({ key: "ArrowRight", preventDefault: () => { prevented = true; } });
  assert.ok(prevented);
  drawFrames();
  const [x, y] = dot();
  assert.ok(x < 200);
  holder.listeners.pointerdown({ button: 0, clientX: 0, clientY: 0, pointerId: 1 });
  holder.listeners.pointermove({ pointerType: "touch", pointerId: 1, clientX: 0, clientY: 50 });
  drawFrames();
  assert.deepEqual(dot(), [x, y]);
  holder.listeners.pointermove({ pointerType: "mouse", pointerId: 1, clientX: 20, clientY: 60 });
  holder.listeners.pointermove({ pointerType: "mouse", pointerId: 1, clientX: 30, clientY: 80 });
  assert.equal(frames.length, 1, "two moves in one frame are drawn once");
  drawFrames();
  const moved = dot();
  assert.ok(moved[0] > x && moved[1] > y);
  holder.listeners.pointerdown({ button: 0, clientX: 200, clientY: 200, pointerId: 2 });
  holder.listeners.pointermove({ pointerType: "touch", pointerId: 2, clientX: 90, clientY: 90 });
  assert.equal(frames.length, 0, "a second finger does not turn the globe");
  holder.listeners.pointerup({ pointerId: 1 });
});

test("the wheel turns the globe and keeps the page still, unless Ctrl is held", () => {
  const { holder, find } = mount({ lat: 0, lng: 0, radiusKm: null });
  const dot = () => [find("globe__dot").attributes.cx, find("globe__dot").attributes.cy].map(Number);
  const before = dot();
  let prevented = 0;
  const wheel = (keys) => holder.listeners.wheel({ deltaX: 0, deltaY: 30, deltaMode: 0, preventDefault: () => { prevented += 1; }, ...keys });
  wheel({ ctrlKey: true });
  assert.deepEqual([prevented, frames.length], [0, 0]);
  wheel({});
  assert.equal(prevented, 1);
  drawFrames();
  assert.ok(dot()[1] < before[1], "scrolling down moves the surface up, as on a map");
});
