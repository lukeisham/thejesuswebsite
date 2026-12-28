// Smoke test of admin/assets/js/admin-mmdd-canvas.js against a fake DOM and a
// fake scene, which stands in for cluster-logic-bridge/mmdd-bridge.js.

const { test, before } = require("node:test");
const assert = require("node:assert/strict");

class Fake {
  children = [];
  style = {};
  listeners = {};
  classList = { add() {} };
  append(...nodes) {
    this.children.push(...nodes);
  }
  replaceChildren(...nodes) {
    this.children = nodes;
  }
  addEventListener(type, listener) {
    this.listeners[type] = listener;
  }
  setAttribute() {}
  remove() {}
}

let canvas;
before(async () => {
  canvas = await import("../assets/js/admin-mmdd-canvas.js");
});

function rig({ refuse = false } = {}) {
  const placed = [];
  const toasts = [];
  let decorate;
  let reloads = 0;
  const stage = {
    open: async () => true,
    reload: async () => (reloads += 1),
    camera: () => ({}),
    destroy() {},
  };
  canvas.mountCanvas(new Fake(), { subfield: { key: "hall", title: "Hall" }, unplaced: [], nodes: [] }, {
    scene: {
      createStage: (options) => ((decorate = options.decorate), stage),
      project: () => ({ scale: 2 }),
    },
    api: {
      placeNode: async (id, point) => {
        if (refuse) throw new Error("taken");
        placed.push({ id, ...point });
      },
    },
    toast: (message, type) => toasts.push(type),
    doc: { createElement: () => new Fake() },
  });
  const card = new Fake();
  decorate(card, () => ({ id: 4, subfield: "hall", local: { x: 10, y: 20, z: 0 }, point: {} }));
  return { card, placed, toasts, reloads: () => reloads };
}

const pointer = (clientX, clientY) => ({ clientX, clientY, stopPropagation() {} });

async function drag(card) {
  card.listeners.pointerdown(pointer(0, 0));
  card.listeners.pointermove(pointer(31, 11));
  await card.listeners.pointerup(pointer(31, 11));
}

test("a drag saves whole numbers in diagram units, and its click travels nowhere", async () => {
  const { card, placed, reloads } = rig();
  await drag(card);
  assert.deepEqual(placed, [{ id: 4, subfield: "hall", x: 26, y: 26, z: 0 }]);
  assert.equal(reloads(), 1);
  let stopped = false;
  card.listeners.click({ stopImmediatePropagation: () => (stopped = true) });
  assert.equal(stopped, true);
});

test("a refused save puts the card back and says why", async () => {
  const { card, toasts, reloads } = rig({ refuse: true });
  await drag(card);
  assert.equal(card.style.translate, "");
  assert.deepEqual(toasts, ["error"]);
  assert.equal(reloads(), 0);
});

test("an arrow key moves a focused record by 10", async () => {
  const { card, placed } = rig();
  card.listeners.keydown({ key: "ArrowRight", preventDefault() {}, stopPropagation() {} });
  await new Promise(setImmediate);
  assert.deepEqual(placed, [{ id: 4, subfield: "hall", x: 20, y: 20, z: 0 }]);
});

test("an added record takes a free point", () => {
  assert.deepEqual(canvas.freePoint([{ x: 500, y: 500, z: 0 }]), { x: 500, y: 580, z: 0 });
});
