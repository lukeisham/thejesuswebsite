// Smoke tests for utils/figures.js. Loads the real ES module with dynamic
// import() (TEST-9); numberFigures runs over a small hand-built fake DOM
// exposing only what it uses (TEST-8).

const { test, describe, before, after } = require("node:test");
const assert = require("node:assert/strict");

let figureCaptionHTML;
let figureTagSize;
let numberFigures;

before(async () => {
  ({ figureCaptionHTML, figureTagSize, numberFigures } = await import(
    "../figures.js"
  ));
});

describe("figureTagSize", () => {
  test("a standard figure takes the stored size", () => {
    assert.deepEqual(figureTagSize(1440, 810, true), { width: 1440, height: 810, stored: true });
  });

  test("another figure is at most 720px wide and never stretched", () => {
    assert.deepEqual(figureTagSize(1440, 960, false), { width: 720, height: 480, stored: false });
    assert.deepEqual(figureTagSize(640, 960, false), { width: 640, height: 960, stored: false });
  });

  test("no size gives 720x480", () => {
    assert.deepEqual(figureTagSize(null, null, true), { width: 720, height: 480, stored: false });
  });
});

describe("figureCaptionHTML", () => {
  test("number and caption on one line, credit on its own line", () => {
    assert.equal(
      figureCaptionHTML({ caption: "A <stone>", credit: "Photo: X", number: 2 }),
      '<figcaption><span class="fig-number">Fig. 2</span> \u2014 <span class="figure-caption">A &lt;stone&gt;</span><span class="figure-credit">Photo: X</span></figcaption>',
    );
  });

  test("credit alone, caption alone, and nothing at all", () => {
    assert.equal(
      figureCaptionHTML({ credit: "Photo: X" }),
      '<figcaption><span class="figure-credit">Photo: X</span></figcaption>',
    );
    assert.equal(
      figureCaptionHTML({ caption: "Cap", credit: "" }),
      '<figcaption><span class="figure-caption">Cap</span></figcaption>',
    );
    assert.equal(figureCaptionHTML({ caption: null, credit: null }), "");
    assert.equal(figureCaptionHTML(), "");
  });
});

// A fake element with just the surface numberFigures touches: children,
// class lookup, prepend/append, removal and adjacent text.
class FakeNode {
  constructor(tag) {
    this.tag = tag;
    this.className = "";
    this.children = [];
    this.ownText = "";
    this.nodeType = tag === "#text" ? 3 : 1;
  }
  get textContent() {
    return this.ownText + this.children.map((c) => c.textContent).join("");
  }
  set textContent(value) {
    this.ownText = value;
    this.children = [];
  }
  get firstChild() {
    return this.children[0] || null;
  }
  appendChild(child) {
    child.parent = this;
    this.children.push(child);
    return child;
  }
  prepend(child) {
    child.parent = this;
    this.children.unshift(child);
  }
  remove() {
    if (this.parent) {
      this.parent.children = this.parent.children.filter((c) => c !== this);
    }
  }
  insertAdjacentText(position, text) {
    assert.equal(position, "afterend");
    const node = new FakeNode("#text");
    node.ownText = text;
    node.parent = this.parent;
    const at = this.parent.children.indexOf(this);
    this.parent.children.splice(at + 1, 0, node);
  }
  querySelector(selector) {
    const wanted = selector.replace(".", "");
    for (const child of this.children) {
      if (child.className === wanted || child.tag === selector) return child;
      const found = child.querySelector(selector);
      if (found) return found;
    }
    return null;
  }
  querySelectorAll(selector) {
    const found = [];
    for (const child of this.children) {
      if (child.tag === selector) found.push(child);
      found.push(...child.querySelectorAll(selector));
    }
    return found;
  }
}

function figureWith(captionChildren) {
  const figure = new FakeNode("figure");
  if (captionChildren) {
    const caption = new FakeNode("figcaption");
    captionChildren.forEach((child) => caption.appendChild(child));
    figure.appendChild(caption);
  }
  return figure;
}

function span(className, text) {
  const node = new FakeNode("span");
  node.className = className;
  node.ownText = text;
  return node;
}

describe("numberFigures", () => {
  const saved = {};

  before(() => {
    saved.Element = globalThis.Element;
    saved.document = globalThis.document;
    globalThis.Element = FakeNode;
    globalThis.document = { createElement: (tag) => new FakeNode(tag) };
  });

  after(() => {
    if (saved.Element === undefined) delete globalThis.Element;
    else globalThis.Element = saved.Element;
    if (saved.document === undefined) delete globalThis.document;
    else globalThis.document = saved.document;
  });

  test("numbers the whole container, captionless figures included", () => {
    const container = new FakeNode("div");
    container.appendChild(figureWith([span("figure-caption", "One")]));
    container.appendChild(figureWith(null));
    container.appendChild(figureWith([span("figure-credit", "Photo: X")]));

    numberFigures(container);

    const captions = container
      .querySelectorAll("figure")
      .map((fig) => fig.querySelector("figcaption").textContent);
    assert.deepEqual(captions, ["Fig. 1 \u2014 One", "Fig. 2", "Fig. 3Photo: X"]);
  });

  test("a re-run renumbers without duplicating the separator", () => {
    const container = new FakeNode("div");
    container.appendChild(figureWith([span("figure-caption", "One")]));

    numberFigures(container);
    numberFigures(container);

    const caption = container.querySelector("figcaption");
    assert.equal(caption.textContent, "Fig. 1 \u2014 One");
  });
});

test("a marked title is italic and a credit address is a link, both escaped", async () => {
  const { figureCaptionHTML } = await import("../figures.js");
  const markup = figureCaptionHTML({ caption: "*A <Title>*", credit: "Museum · Source https://example.org/x" });
  assert.match(markup, /<cite>A &lt;Title&gt;<\/cite>/);
  assert.match(markup, /Museum · <a href="https:\/\/example.org\/x">Source<\/a>/);
});
