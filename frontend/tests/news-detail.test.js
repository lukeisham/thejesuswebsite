// news-detail.js smoke test. The module reads the DOM at import time, so it
// runs over a small fake DOM (TEST-8) with a stubbed fetch.
//
// Run with: node --test frontend/tests/news-detail.test.js

const { test, describe, before, after } = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");

const MODULE_URL = `file://${path.join(__dirname, "../assets/js/news-detail.js")}`;

function fakeNode() {
  return {
    hidden: false,
    innerHTML: "",
    textContent: "",
    href: "",
    content: "",
    dataset: {},
    setAttribute() {},
    appendChild() {},
    remove() {},
    querySelector: () => null,
    querySelectorAll: () => [],
  };
}

/**
 * Load a fresh copy of the page script for one article row, and wait until it
 * shows the content. `run` keeps each copy apart in the module cache.
 */
async function renderArticle(article, run) {
  const nodes = new Map();
  const node = (id) => {
    if (!nodes.has(id)) nodes.set(id, fakeNode());
    return nodes.get(id);
  };
  let shown;
  const contentShown = new Promise((resolve) => { shown = resolve; });
  Object.defineProperty(node("news-content"), "hidden", {
    set(value) { if (value === false) shown(); },
  });

  globalThis.window = {
    location: {
      pathname: "/news-and-blog/news/sample",
      href: "https://example.test/news-and-blog/news/sample",
      origin: "https://example.test",
    },
  };
  globalThis.document = {
    readyState: "complete",
    title: "",
    head: fakeNode(),
    getElementById: node,
    querySelector: () => null,
    querySelectorAll: () => [],
    createElement: fakeNode,
  };
  globalThis.fetch = async () => ({ ok: true, status: 200, json: async () => article });

  await import(`${MODULE_URL}?run=${run}`);
  await contentShown;
  return { node, title: globalThis.document.title };
}

describe("news-detail.js", () => {
  const saved = {};
  before(() => {
    for (const name of ["document", "window", "fetch"]) saved[name] = globalThis[name];
  });
  after(() => Object.assign(globalThis, saved));

  test("shows the columns that the API sends", async () => {
    const page = await renderArticle({
      slug: "sample",
      news_article_title: "Sample find",
      news_article_url: "https://example.test/story",
      news_article_date: "2026-03-05",
      news_article_author: "A. Writer",
      news_article_publisher: "Sample Press",
      metadata_keywords: "dig, , scroll",
    }, 1);

    assert.equal(page.node("page-h1").textContent, "Sample find");
    assert.match(page.node("news-meta").textContent, /^Sample Press · A\. Writer · .*2026$/);
    assert.equal(page.node("news-source-link").hidden, false);
    assert.equal(page.node("news-external-link").href, "https://example.test/story");
    assert.equal(page.node("news-source-name").textContent, "Sample Press");
    assert.equal(
      page.node("news-keywords-items").innerHTML,
      '<span class="badge">dig</span><span class="badge">scroll</span>',
    );
    assert.match(page.title, /^Sample find — News/);
  });

  test("hides the source link for a script URL, and hides empty keywords", async () => {
    const page = await renderArticle({
      slug: "sample",
      news_article_title: "Sample find",
      news_article_url: "javascript:alert(1)",
      metadata_keywords: null,
    }, 2);

    assert.equal(page.node("news-source-link").hidden, true);
    assert.equal(page.node("news-external-link").href, "");
    assert.equal(page.node("news-keywords").hidden, true);
  });
});
