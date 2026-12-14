// Smoke tests for utils/video-embed.js — node:test + node:assert.
// A hand-built fake DOM stands in for the browser (TEST-8).

const { test, describe, beforeEach, afterEach, mock } = require("node:test");
const assert = require("node:assert/strict");

const MODULE = "../video-embed.js";
const GOOD = '[video id="abc_DEF-123" title="An invented talk"]';

class FakeElement {
  constructor(tagName, textContent = "") {
    this.tagName = tagName;
    this.textContent = textContent;
    this.children = [];
    this.listeners = {};
    this.replacedWith = null;
  }
  append(...nodes) {
    this.children.push(...nodes);
  }
  replaceChildren(...nodes) {
    this.children = nodes;
  }
  replaceWith(node) {
    this.replacedWith = node;
  }
  addEventListener(type, handler) {
    this.listeners[type] = handler;
  }
  focus() {}
}

const containerOf = (paragraphs) => ({ querySelectorAll: () => paragraphs });

describe("utils/video-embed", () => {
  beforeEach(() => {
    global.document = { createElement: (tag) => new FakeElement(tag) };
    mock.method(console, "warn", () => {});
  });

  afterEach(() => {
    delete global.document;
    mock.restoreAll();
  });

  test("a shortcode becomes a play box that requests nothing", async () => {
    const { embedVideos } = await import(MODULE);
    const paragraph = new FakeElement("p", GOOD);
    embedVideos(containerOf([paragraph]));

    const box = paragraph.replacedWith;
    assert.equal(box.className, "video-embed");
    assert.deepEqual(box.children.map((c) => c.tagName), ["button"]);
    assert.equal(box.children[0].children[0].textContent, "Play video: An invented talk");
  });

  test("pressing play swaps in the no-cookie player", async () => {
    const { embedVideos } = await import(MODULE);
    const paragraph = new FakeElement("p", GOOD);
    embedVideos(containerOf([paragraph]));

    const box = paragraph.replacedWith;
    box.children[0].listeners.click();

    const [player] = box.children;
    assert.equal(player.tagName, "iframe");
    assert.equal(player.src, "https://www.youtube-nocookie.com/embed/abc_DEF-123?autoplay=1");
    assert.equal(player.title, "An invented talk");
  });

  test("a bad id or a shortcode inside prose stays as text and warns", async () => {
    const { embedVideos } = await import(MODULE);
    const bad = new FakeElement("p", '[video id="../evil" title="x"]');
    const inline = new FakeElement("p", `Watch this: ${GOOD}`);
    embedVideos(containerOf([bad, inline]));

    assert.equal(bad.replacedWith, null);
    assert.equal(inline.replacedWith, null);
    assert.equal(console.warn.mock.callCount(), 2);
  });
});
