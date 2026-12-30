// Smoke tests for the paged list pages: each shows 25 rows with a link to the
// next 25, prints the whole list, and uses the list thumbnail standard.
// The modules run at import time against document globals, so a small
// hand-built fake DOM stands in for the page (TEST-8). Each case imports a
// fresh copy of the module through a query string.

const { test, describe, beforeEach, afterEach } = require("node:test");
const assert = require("node:assert/strict");

const realFetch = globalThis.fetch;
const GLOBAL_NAMES = ["document", "window", "history", "sessionStorage", "requestAnimationFrame", "Element", "performance"];
const realGlobals = Object.fromEntries(GLOBAL_NAMES.map((name) => [name, globalThis[name]]));

class FakeElement {
  hidden = false;
  children = [];
  className = "";
  textContent = "";
  value = "";
  dataset = {};
  attrs = {};
  classList = { add() {}, remove() {}, toggle() {} };
  _html = "";
  constructor(tag = "div") { this.tag = tag; }
  appendChild(child) { this.children.push(child); return child; }
  before() {}
  setAttribute(name, value) { this.attrs[name] = value; }
  listeners = {};
  addEventListener(type, listener) { this.listeners[type] = listener; }
  removeEventListener() {}
  replaceChildren(...children) { this.children = children; this._html = ""; }
  querySelector() { return null; }
  querySelectorAll() { return []; }
  set innerHTML(value) { this._html = value; if (value === "") this.children = []; }
  get innerHTML() { return this._html; }
  get firstElementChild() { return this._html ? new FakeElement() : null; }
}

let elements;
let storage;
let fetchedUrls;
let createdElements;
let documentListeners;
let fetchItems;
// How the page was reached. "back_forward" is the only visit that reuses the saved list.
let navType;

const makeElement = (tag) => {
  const el = new FakeElement(tag);
  createdElements.push(el);
  return el;
};

function installFakeBrowser() {
  elements = new Map();
  storage = new Map();
  fetchedUrls = [];
  createdElements = [];
  documentListeners = {};
  fetchItems = [SAMPLE_ITEM];
  navType = "back_forward";
  globalThis.performance = {
    getEntriesByType: (type) => (type === "navigation" ? [{ type: navType }] : []),
  };
  const byId = (id) => {
    if (!elements.has(id)) elements.set(id, new FakeElement());
    return elements.get(id);
  };
  globalThis.document = {
    readyState: "complete",
    body: new FakeElement(),
    getElementById: byId,
    createElement: makeElement,
    createElementNS: makeElement,
    createTextNode: (text) => ({ textContent: text }),
    querySelector: () => null,
    addEventListener(type, listener) {
      (documentListeners[type] ??= []).push(listener);
    },
  };
  globalThis.Element = FakeElement;
  globalThis.window = {
    scrollY: 0,
    scrollTo() {},
    location: { search: "?q=stone", pathname: "/evidence/search.html" },
    addEventListener() {},
  };
  window.location.href = `https://example.test${window.location.pathname}${window.location.search}`;
  globalThis.history = {
    state: null,
    pushState: (state, title, path) => visit(path),
    replaceState: (state, title, path) => visit(path),
  };
  globalThis.sessionStorage = {
    getItem: (key) => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, String(value)),
    removeItem: (key) => storage.delete(key),
  };
  globalThis.requestAnimationFrame = (callback) => callback();
  globalThis.fetch = async (url) => {
    fetchedUrls.push(url);
    const body = {
      items: fetchItems,
      total: fetchItems.length,
      page: 1,
      limit: 20,
      totalPages: 1,
    };
    return { ok: true, status: 200, json: async () => body };
  };
}

function visit(path) {
  const url = new URL(path, "https://example.test");
  Object.assign(window.location, { href: url.href, pathname: url.pathname, search: url.search });
}

const SAMPLE_ITEM = {
  slug: "a-post",
  title: "A",
  essay_title: "A",
  blog_title: "A",
  _title: "A",
  created_at: "2024-03-15T12:00:00Z",
};

let importCount = 0;
const loadPage = (file) => import(`../assets/js/${file}?case=${importCount++}`);
const settle = () => new Promise((resolve) => setImmediate(resolve));

beforeEach(installFakeBrowser);

afterEach(() => {
  globalThis.fetch = realFetch;
  for (const name of GLOBAL_NAMES) {
    if (realGlobals[name] === undefined) delete globalThis[name];
    else globalThis[name] = realGlobals[name];
  }
});

// ── Paging ───────────────────────────────────────────────────────────────────

const manyItems = (count) =>
  Array.from({ length: count }, (_, i) => ({ ...SAMPLE_ITEM, slug: `item-${i}` }));

const jsonResponse = (body, status = 200) => ({
  ok: status < 400,
  status,
  json: async () => body,
});

// Answers as paginate() in api/models/model-helpers.js does.
function servePages(all) {
  globalThis.fetch = async (url) => {
    fetchedUrls.push(url);
    if (url.includes("/categories")) return jsonResponse([]);
    const params = new URLSearchParams(url.split("?")[1]);
    const page = Number(params.get("page"));
    const limit = Number(params.get("limit"));
    const items = all.slice((page - 1) * limit, page * limit);
    return jsonResponse({ items, total: all.length, page, limit, totalPages: Math.ceil(all.length / limit) });
  };
}

const rowsUrls = () => fetchedUrls.filter((url) => !url.includes("/categories"));
const clickNext = async () => {
  elements.get("next-page").listeners.click({ button: 0, preventDefault() {} });
  await settle();
};

const SERVER_PAGED = [
  ["blog-list.js", "card-grid"],
  ["news-list.js", "card-grid"],
  ["essays-list.js", "card-grid"],
  ["historiography-list.js", "card-grid"],
  ["evidence-list.js", "evidence-list"],
];

for (const [file, listId] of SERVER_PAGED) {
  test(`${file} shows 25 rows, with links to the next 25 and back`, async () => {
    servePages(manyItems(30));
    await loadPage(file);
    await settle();
    assert.equal(elements.get(listId).children.length, 25);
    assert.equal(elements.get("next-page").hidden, false);
    assert.ok(elements.get("next-page").href.includes("page=2"));
    await clickNext();
    assert.equal(elements.get(listId).children.length, 5);
    assert.equal(elements.get("next-page").hidden, true);
    assert.equal(new URLSearchParams(rowsUrls().at(-1).split("?")[1]).get("page"), "2");
    const previous = createdElements.find((element) => element.className === "next-page previous-page");
    assert.equal(previous.hidden, false);
    previous.listeners.click({ button: 0, preventDefault() {} });
    await settle();
    assert.equal(elements.get(listId).children.length, 25);
    assert.equal(previous.hidden, true);
  });
}

test("responses-list slices the whole list its one request returns", async () => {
  let requests = 0;
  globalThis.fetch = async () => {
    requests++;
    return jsonResponse(manyItems(30));
  };
  await loadPage("responses-list.js");
  await settle();
  assert.equal(elements.get("card-grid").children.length, 25);
  await clickNext();
  assert.equal(elements.get("card-grid").children.length, 5);
  assert.equal(requests, 1);
});

test("evidence-list replaces an embedded snapshot when nothing is published any more", async () => {
  window.location.search = "";
  fetchItems = [];
  document.getElementById("evidence-list-data").textContent = JSON.stringify(manyItems(2));
  await loadPage("evidence-list.js");
  await settle();
  assert.equal(elements.get("empty-state").hidden, false);
  assert.equal(elements.get("evidence-list").children.length, 0);
});

// ── List thumbnails ──────────────────────────────────────────────────────────
// The standard: the registered thumbnail derivative where one exists, the
// stored picture itself where none does, a placeholder <div> where no
// thumbnail is set, alt="", lazy loading, and tag dimensions matching the
// CSS box (80x80 rows and cards, 64x64 evidence and search rows).

const thumbImages = () =>
  createdElements.filter(
    (el) => el.tag === "img" && el.className.includes("thumb"),
  );
const placeholders = () =>
  createdElements.filter((el) => el.className.includes("thumb--empty"));
const cardMarkup = () =>
  createdElements
    .map((el) => String(el._html || ""))
    .filter((markup) => markup.includes("card-thumbnail"))
    .join("\n");

function assertRowThumbnail(img, src) {
  assert.equal(img.src, src);
  assert.equal(img.alt, "");
  assert.equal(img.loading, "lazy");
  assert.equal(img.width, 80);
  assert.equal(img.height, 80);
}

describe("list thumbnails", () => {
  test("blog list uses the derivative before the stored picture and hero", async () => {
    fetchItems = [{
      ...SAMPLE_ITEM,
      blog_thumbnail: "/uploads/blog.jpg",
      blog_thumbnail_thumb_path: "/uploads/blog-thumb.jpg",
      hero_image: "/uploads/hero.jpg",
    }];
    await loadPage("blog-list.js");
    await settle();
    assert.equal(thumbImages().length, 1);
    assertRowThumbnail(thumbImages()[0], "/uploads/blog-thumb.jpg");
    assert.equal(placeholders().length, 0);
  });

  test("blog list keeps the hero fallback only where no thumbnail is set", async () => {
    fetchItems = [{ ...SAMPLE_ITEM, hero_image: "/uploads/hero.jpg" }];
    await loadPage("blog-list.js");
    await settle();
    assertRowThumbnail(thumbImages()[0], "/uploads/hero.jpg");
  });

  test("blog list with no picture renders the placeholder div", async () => {
    await loadPage("blog-list.js");
    await settle();
    assert.equal(thumbImages().length, 0);
    assert.equal(placeholders().length, 1);
    assert.equal(placeholders()[0].tag, "div");
    assert.equal(placeholders()[0].attrs["aria-hidden"], "true");
  });

  test("news list uses the derivative, then the stored picture", async () => {
    fetchItems = [{
      ...SAMPLE_ITEM,
      news_article_title: "News",
      news_article_thumbnail: "/uploads/news.gif",
      news_article_thumbnail_thumb_path: null,
    }];
    await loadPage("news-list.js");
    await settle();
    assertRowThumbnail(thumbImages()[0], "/uploads/news.gif");
  });

  test("landing rows use derivatives and never the blog hero", async () => {
    fetchItems = [{
      ...SAMPLE_ITEM,
      news_article_title: "News",
      news_article_thumbnail: "/uploads/news.jpg",
      news_article_thumbnail_thumb_path: "/uploads/news-thumb.jpg",
      blog_thumbnail: null,
      blog_thumbnail_thumb_path: null,
      hero_image: "/uploads/hero.jpg",
      blog_content_plain: "Words",
    }];
    await loadPage("news-and-blog.js");
    await settle();
    assert.equal(thumbImages().length, 1);
    assertRowThumbnail(thumbImages()[0], "/uploads/news-thumb.jpg");
    assert.equal(placeholders().length, 1);
  });

  test("essay cards show the derivative thumbnail", async () => {
    fetchItems = [{
      ...SAMPLE_ITEM,
      essay_thumbnail: "/uploads/essay.jpg",
      essay_thumbnail_thumb_path: "/uploads/essay-thumb.jpg",
    }];
    await loadPage("essays-list.js");
    await settle();
    assert.ok(
      cardMarkup().includes(
        '<img class="card-thumbnail" src="/uploads/essay-thumb.jpg" alt="" loading="lazy" width="80" height="80" />',
      ),
      cardMarkup(),
    );
  });

  test("essay cards with no thumbnail set show the placeholder", async () => {
    await loadPage("essays-list.js");
    await settle();
    assert.ok(
      cardMarkup().includes(
        '<div class="card-thumbnail card-thumbnail--empty" aria-hidden="true"></div>',
      ),
      cardMarkup(),
    );
  });

  test("response cards fall back to the stored picture without a derivative", async () => {
    const item = {
      ...SAMPLE_ITEM,
      response_title: "Response",
      response_thumbnail: "/uploads/response.gif",
      response_thumbnail_thumb_path: null,
    };
    globalThis.fetch = async () => ({
      ok: true,
      status: 200,
      json: async () => [item],
    });
    await loadPage("responses-list.js");
    await settle();
    assert.ok(
      cardMarkup().includes('src="/uploads/response.gif"'),
      cardMarkup(),
    );
  });

  test("historiography cards show the derivative, placeholder when unset", async () => {
    fetchItems = [
      {
        ...SAMPLE_ITEM,
        historiography_thumbnail: "/uploads/hist.jpg",
        historiography_thumbnail_thumb_path: "/uploads/hist-thumb.jpg",
      },
      { ...SAMPLE_ITEM, slug: "b-post" },
    ];
    await loadPage("historiography-list.js");
    await settle();
    const markup = cardMarkup();
    assert.ok(markup.includes('src="/uploads/hist-thumb.jpg"'), markup);
    assert.ok(markup.includes("card-thumbnail--empty"), markup);
  });

  test("evidence rows use the thumbnail path at the CSS size", async () => {
    fetchItems = [{
      ...SAMPLE_ITEM,
      primary_verse: "John 3:16",
      thumbnail_path: "/uploads/evidence-thumb.jpg",
    }];
    await loadPage("evidence-list.js");
    await settle();
    const markup = createdElements.map((el) => String(el._html || "")).join("\n");
    assert.ok(markup.includes('data-src="/uploads/evidence-thumb.jpg"'), markup);
    assert.ok(markup.includes('alt=""'), markup);
    assert.ok(markup.includes('width="64"'), markup);
    assert.ok(markup.includes('height="64"'), markup);
    assert.ok(markup.includes('loading="lazy"'), markup);
  });

  test("evidence rows with no thumbnail render the placeholder", async () => {
    await loadPage("evidence-list.js");
    await settle();
    const markup = createdElements.map((el) => String(el._html || "")).join("\n");
    assert.ok(
      markup.includes(
        '<div class="evidence-row__thumb-placeholder" aria-hidden="true"></div>',
      ),
      markup,
    );
  });

  test("search rows use the standard thumbnail and placeholder", async () => {
    const results = [
      {
        slug: "a",
        title: "With picture",
        snippet: "stone",
        result_type: "evidence",
        thumbnail: "/uploads/search-thumb.jpg",
      },
      {
        slug: "b",
        title: "Without picture",
        snippet: "stone",
        result_type: "essays",
        thumbnail: null,
      },
    ];
    globalThis.fetch = async () => ({
      ok: true,
      status: 200,
      json: async () => results,
    });
    await loadPage("search.js");
    await settle();
    const markup = String(elements.get("search-results").innerHTML);
    assert.ok(markup.includes('data-src="/uploads/search-thumb.jpg"'), markup);
    assert.ok(markup.includes('alt=""'), markup);
    assert.ok(markup.includes('width="64"'), markup);
    assert.ok(markup.includes('height="64"'), markup);
    assert.ok(
      markup.includes(
        '<div class="search-result-row__thumb-placeholder" aria-hidden="true"></div>',
      ),
      markup,
    );
  });
});

// ── Print ────────────────────────────────────────────────────────────────────
// footer.js sends print:prepare with waitUntil; the page must hold the print
// until the whole list is rendered, and must fail the print otherwise.

// Dispatches print:prepare the way footer.js does and collects the waited promises.
function sendPrintPrepare() {
  const pending = [];
  const event = { detail: { waitUntil: (promise) => pending.push(promise) } };
  (documentListeners["print:prepare"] ?? []).forEach((listener) => listener(event));
  return pending;
}

test("evidence-list prints the whole list, not only the page on screen", async () => {
  servePages(manyItems(130));
  await loadPage("evidence-list.js");
  await settle();
  await Promise.all(sendPrintPrepare());
  assert.equal(elements.get("evidence-list").children.length, 130);
});

test("evidence-list print fails when the list does not load", async () => {
  await loadPage("evidence-list.js");
  await settle();
  globalThis.fetch = async () => jsonResponse({ error: "boom" }, 500);
  await assert.rejects(Promise.all(sendPrintPrepare()));
});
