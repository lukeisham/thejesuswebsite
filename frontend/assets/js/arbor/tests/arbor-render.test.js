// Arbor render tests — node:test + node:assert, against the real module and a
// fake DOM (TEST-8). The lane layout itself is tested in arbor-lanes.test.js.
//
// Run with: node --test frontend/assets/js/arbor/tests/arbor-render.test.js

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");

// ── Branch headings, run against the real module and a fake DOM ──────────────

describe("arbor-render: branch headings", function () {
  function fakeElement(tag) {
    return {
      tag, className: "", style: {}, dataset: {}, children: [], offsetHeight: 80,
      set innerHTML(_value) { this.children = []; },
      setAttribute(name, value) {
        if (name === "style") {
          for (const part of value.split(";")) {
            const [key, v] = part.split(":");
            this.style[key] = v;
          }
        }
      },
      appendChild(child) { this.children.push(child); },
      replaceChildren() { this.children = []; },
      getBoundingClientRect: () => ({ height: 0 }),
    };
  }

  test("puts a heading above the top card of a listed branch only", async function (t) {
    const diagram = fakeElement("div");
    const byId = { "arbor-canvas": fakeElement("div"), "arbor-diagram": diagram };
    globalThis.document = {
      getElementById: (id) => byId[id] || null,
      createElement: fakeElement,
      createElementNS: (_ns, tag) => fakeElement(tag),
      createTextNode: (text) => ({ text }),
      fonts: { ready: Promise.resolve() },
    };
    globalThis.requestAnimationFrame = (fn) => fn();
    t.mock.method(console, "warn", () => {});
    const render = await import("../arbor-render.js");
    render.init();

    const node = (id, slug, x, y) => ({ id, slug, title: slug, x, y });
    render.renderArbor(
      [node(1, "the-logos", 500, 40), node(2, "protoevangelium", 500, 230)],
      [{ source_id: 1, target_id: 2, relationship_type: "root" }],
    );
    await new Promise((resolve) => setImmediate(resolve));

    const headings = diagram.children.filter((el) => el.className === "arbor-branch-heading");
    assert.equal(headings.length, 1);
    assert.equal(headings[0].children[0].text, "Redemptive purpose");
    assert.deepEqual({ ...headings[0].style }, { left: "290px", top: "100px" });
    assert.equal(console.warn.mock.callCount(), 1, "the four absent slugs are reported");
  });

  test("names each lane of a named branch and widens the pan limit", async function () {
    // Runs after the first test, which installed the fake DOM and called init().
    const diagram = globalThis.document.getElementById("arbor-diagram");
    const render = await import("../arbor-render.js");
    const node = (id, slug) => ({ id, slug, title: slug });
    const lanes = [3, 4, 5, 6, 7, 8];
    render.renderArbor(
      [node(1, "the-logos"), node(2, "the-sceptre-of-judah"), ...lanes.map((id) => node(id, `n${id}`))],
      [
        { source_id: 1, target_id: 2, relationship_type: "root" },
        ...lanes.map((id) => ({ source_id: 2, target_id: id, relationship_type: "leads_to" })),
      ],
    );

    const names = diagram.children.filter((el) => el.className === "arbor-branch-subheading");
    assert.equal(names.length, 6);
    assert.equal(names[0].children[0].text, "Family and birth");
    assert.equal(names[0].style.left, "540px");
    assert.equal(names[0].style.top, "140px");
    assert.equal(render.getNodePositions().get(3).x, 790, "a named branch's lanes start after the names");
    assert.ok(render.getContentBox().maxX >= 1030, "the lane cards are inside the pan limit");
  });

  test("draws every node, under the root or out of its reach", async function () {
    // Runs after the test above, which installed the fake DOM and called init().
    const render = await import("../arbor-render.js");
    const node = (id) => ({ id, slug: `n${id}`, title: `n${id}`, x: null, y: null });
    render.renderArbor(
      [node(1), node(2), node(3), node(4)],
      [
        { source_id: 1, target_id: 2, relationship_type: "root" },
        { source_id: 2, target_id: 3, relationship_type: "supports" },
        { source_id: 4, target_id: 2, relationship_type: "related" },
      ],
    );

    const positions = render.getNodePositions();
    assert.deepEqual([...positions.keys()].sort(), [1, 2, 3, 4]);
    assert.ok(positions.get(2).x > positions.get(1).x);
    assert.ok(positions.get(4).y > positions.get(3).y);
  });
});
