// The keyboard test of the travel controls (app law 7). Cards and choices are
// buttons, so a click is also Enter; this covers `[`, `]`, Back and Next.

import { test } from "node:test";
import assert from "node:assert/strict";
import { createControls } from "../mmdd-controls.js";
import { createJourney } from "../mmdd-journey.js";

class Fake {
  children = [];
  listeners = {};
  focused = false;
  addEventListener(type, listener) {
    this.listeners[type] = listener;
  }
  append(...nodes) {
    this.children.push(...nodes);
  }
  replaceChildren(...nodes) {
    this.children = nodes;
  }
  querySelector() {
    return this.children[0]?.children[0] ?? null;
  }
  focus() {
    this.focused = true;
  }
}

function rig(links) {
  const [list, back, next] = [new Fake(), new Fake(), new Fake()];
  const calls = [];
  const journey = createJourney();
  journey.addLinks(links);
  journey.start(1);
  createControls({
    list,
    back,
    next,
    keyTargets: [list],
    onGo: (id) => calls.push(id),
    onBack: () => calls.push("back"),
    doc: { createElement: () => new Fake() },
  }).render(journey, (id) => `R${id}`);
  const press = (key) => list.listeners.keydown({ key, preventDefault() {} });
  return { list, back, next, calls, press };
}

const link = (source_id, target_id) => ({ source_id, target_id, relationship_type: "supports" });

test("] takes the only child, and [ does nothing at the start", () => {
  const { calls, press, next } = rig([link(1, 2)]);
  press("[");
  press("]");
  next.listeners.click();
  assert.deepEqual(calls, [2, 2]);
});

test("at a fork ] moves the focus to the choices", () => {
  const { list, calls, press } = rig([link(1, 2), link(1, 3)]);
  press("]");
  assert.deepEqual(calls, []);
  assert.equal(list.children[0].children[0].focused, true);
  assert.equal(list.children[0].children[0].textContent, "Supports: R2");
});
