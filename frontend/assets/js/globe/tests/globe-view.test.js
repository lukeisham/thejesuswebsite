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
  const [x, y] = dot();
  assert.ok(x < 200);
  holder.listeners.pointerdown({ button: 0, clientX: 0, clientY: 0, pointerId: 1 });
  holder.listeners.pointermove({ pointerType: "touch", clientX: 0, clientY: 50 });
  assert.deepEqual(dot(), [x, y]);
  holder.listeners.pointermove({ pointerType: "mouse", clientX: 30, clientY: 80 });
  assert.ok(dot()[0] > x && dot()[1] > y);
  holder.listeners.pointerup();
});
