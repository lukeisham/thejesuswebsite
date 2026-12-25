// Smoke tests for the infinite-scroll list pages (blog-list, essays-list,
// historiography-list): each reads page and limit from the paginated API and
// restores its sessionStorage cache together with the paging state, so a
// reader who goes back keeps scrolling past the cached pages. The list
// thumbnail standard is covered for every list that shows one.
// The modules run at import time against document globals, so a small
// hand-built fake DOM stands in for the page (TEST-8). Each case imports a
// fresh copy of the module through a query string.

const { test, describe, beforeEach, afterEach } = require("node:test");
const assert = require("node:assert/strict");

const realFetch = globalThis.fetch;
const GLOBAL_NAMES = ["document", "window", "sessionStorage", "IntersectionObserver", "requestAnimationFrame", "Element", "performance"];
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
  setAttribute(name, value) { this.attrs[name] = value; }
  addEventListener() {}
  removeEventListener() {}
  querySelector() { return null; }
  querySelectorAll() { return []; }
  set innerHTML(value) { this._html = value; if (value === "") this.children = []; }
  get innerHTML() { return this._html; }
  get firstElementChild() { return this._html ? new FakeElement() : null; }
}

let elements;
let storage;
let observerCallback;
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
  observerCallback = null;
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
  };
  globalThis.sessionStorage = {
    getItem: (key) => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, String(value)),
    removeItem: (key) => storage.delete(key),
  };
  globalThis.IntersectionObserver = class {
    constructor(callback) { observerCallback = callback; }
    observe() {}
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

const SAMPLE_ITEM = {
  slug: "a-post",
  title: "A",
  essay_title: "A",
  blog_title: "A",
  _title: "A",
  created_at: "2024-03-15T12:00:00Z",
};

const PAGES = [
  { name: "blog-list", file: "blog-list.js", key: "blog_list_items_v2", path: "/api/blog-posts" },
  { name: "essays-list", file: "essays-list.js", key: "essays_list_items", path: "/api/essays" },
  { name: "historiography-list", file: "historiography-list.js", key: "historiography_list_items", path: "/api/historiography" },
];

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

for (const page of PAGES) {
  describe(page.name, () => {
    test("first load asks the API for page 1 with a limit and stores the paging state", async () => {
      await loadPage(page.file);
      await settle();
      assert.equal(fetchedUrls.length, 1);
      assert.ok(fetchedUrls[0].startsWith(`${page.path}?`), fetchedUrls[0]);
      const params = new URLSearchParams(fetchedUrls[0].split("?")[1]);
      assert.equal(params.get("page"), "1");
      assert.equal(params.get("limit"), "20");
      const saved = JSON.parse(storage.get(page.key));
      assert.equal(saved.items.length, 1);
      assert.equal(saved.hasMore, false);
    });

    test("a cache that has more pages restores the items and keeps the sentinel active", async () => {
      storage.set(page.key, JSON.stringify({ items: [SAMPLE_ITEM], currentPage: 2, hasMore: true }));
      await loadPage(page.file);
      assert.equal(fetchedUrls.length, 0);
      assert.equal(elements.get("card-grid").children.length, 1);
      assert.equal(elements.get("scroll-sentinel").hidden, false);
      assert.equal(elements.get("end-of-list").hidden, true);
    });

    test("scrolling after a restore fetches the page after the cached ones", async () => {
      storage.set(page.key, JSON.stringify({ items: [SAMPLE_ITEM], currentPage: 2, hasMore: true }));
      await loadPage(page.file);
      observerCallback([{ isIntersecting: true }]);
      await settle();
      assert.equal(fetchedUrls.length, 1);
      assert.equal(new URLSearchParams(fetchedUrls[0].split("?")[1]).get("page"), "2");
    });

    test("a cache that reached the last page restores the end state", async () => {
      storage.set(page.key, JSON.stringify({ items: [SAMPLE_ITEM], currentPage: 1, hasMore: false }));
      await loadPage(page.file);
      assert.equal(fetchedUrls.length, 0);
      assert.equal(elements.get("scroll-sentinel").hidden, true);
      assert.equal(elements.get("end-of-list").hidden, false);
    });

    test("an older cache without paging state is discarded and the list reloads", async () => {
      storage.set(page.key, JSON.stringify([SAMPLE_ITEM]));
      await loadPage(page.file);
      await settle();
      assert.equal(fetchedUrls.length, 1);
      assert.equal(JSON.parse(storage.get(page.key)).currentPage, 1);
    });
  });
}

// ── Visit type ───────────────────────────────────────────────────────────────
// A new visit must fetch the list again; only Back or Forward reuses the saved copy.

const VISIT_CASES = [
  { name: "blog-list", file: "blog-list.js", key: "blog_list_items_v2" },
  { name: "news-list", file: "news-list.js", key: "news_list_items_v2" },
  { name: "essays-list", file: "essays-list.js", key: "essays_list_items" },
  { name: "historiography-list", file: "historiography-list.js", key: "historiography_list_items" },
];

for (const page of VISIT_CASES) {
  test(`${page.name} ignores a saved list on a new visit and fetches it`, async () => {
    navType = "navigate";
    storage.set(page.key, JSON.stringify({ items: [{ ...SAMPLE_ITEM, slug: "gone" }], currentPage: 2, hasMore: true }));
    await loadPage(page.file);
    await settle();
    assert.equal(fetchedUrls.length, 1);
    assert.equal(elements.get("card-grid").children.length, 1);
    assert.equal(JSON.parse(storage.get(page.key)).items[0].slug, "a-post");
  });
}

// The responses API answers a bare array, so this list needs its own fetch and cache shape.
for (const [visit, fetches, shownSlug] of [["navigate", 1, "a-post"], ["back_forward", 0, "gone"]]) {
  test(`responses-list on a ${visit} visit shows the ${shownSlug === "gone" ? "saved" : "fetched"} list`, async () => {
    navType = visit;
    let requests = 0;
    globalThis.fetch = async () => {
      requests++;
      return { ok: true, status: 200, json: async () => [SAMPLE_ITEM] };
    };
    storage.set("responses_list_items", JSON.stringify({ items: [{ ...SAMPLE_ITEM, slug: "gone" }], currentPage: 1, hasMore: false }));
    await loadPage("responses-list.js");
    await settle();
    assert.equal(requests, fetches);
    assert.equal(elements.get("card-grid").children.length, 1);
    assert.equal(JSON.parse(storage.get("responses_list_items")).items[0].slug, shownSlug);
  });
}

// ── Paging after Back ────────────────────────────────────────────────────────

const manyItems = (count) =>
  Array.from({ length: count }, (_, i) => ({ ...SAMPLE_ITEM, slug: `item-${i}` }));

test("responses-list keeps loading past the saved page after Back", async () => {
  globalThis.fetch = async () => ({ ok: true, status: 200, json: async () => manyItems(25) });
  storage.set("responses_list_items", JSON.stringify({ items: manyItems(20), currentPage: 2, hasMore: true }));
  await loadPage("responses-list.js");
  assert.equal(elements.get("scroll-sentinel").hidden, false);
  observerCallback([{ isIntersecting: true }]);
  await settle();
  assert.equal(elements.get("card-grid").children.length, 25);
  assert.equal(JSON.parse(storage.get("responses_list_items")).hasMore, false);
});

test("evidence-list restores every saved page and fetches the next one on scroll", async () => {
  storage.set("evidence_list_items", JSON.stringify({ items: manyItems(40), currentPage: 3, hasMore: true, filters: {} }));
  await loadPage("evidence-list.js");
  await settle();
  // The page also reads the categories in use, which is not a fetch of rows.
  const listUrls = () => fetchedUrls.filter((url) => url !== "/api/evidence/categories");
  assert.equal(listUrls().length, 0);
  assert.equal(elements.get("evidence-list").children.length, 40);
  observerCallback([{ isIntersecting: true }]);
  await settle();
  assert.equal(new URLSearchParams(listUrls()[0].split("?")[1]).get("page"), "3");
});

test("evidence-list ignores a saved list on a new visit", async () => {
  navType = "navigate";
  storage.set("evidence_list_items", JSON.stringify({ items: manyItems(40), currentPage: 3, hasMore: true, filters: {} }));
  await loadPage("evidence-list.js");
  await settle();
  assert.equal(elements.get("evidence-list").children.length, 1);
});

test("evidence-list clears an embedded snapshot when nothing is published any more", async () => {
  navType = "navigate";
  fetchItems = [];
  document.getElementById("evidence-list-data").textContent = JSON.stringify(manyItems(2));
  await loadPage("evidence-list.js");
  await settle();
  assert.equal(elements.get("empty-state").hidden, false);
  assert.equal(elements.get("evidence-list").children.length, 0);
  assert.equal(storage.has("evidence_list_items"), false);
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
// until every entry of the list is rendered, and must fail the print otherwise.

// Dispatches print:prepare the way footer.js does and collects the waited promises.
function sendPrintPrepare() {
  const pending = [];
  const event = { detail: { waitUntil: (promise) => pending.push(promise) } };
  (documentListeners["print:prepare"] ?? []).forEach((listener) => listener(event));
  return pending;
}

const jsonResponse = (body, status = 200) => ({
  ok: status < 400,
  status,
  json: async () => body,
});

test("evidence-list prints every page, not only the loaded one", async () => {
  navType = "navigate";
  const all = manyItems(25);
  globalThis.fetch = async (url) => {
    fetchedUrls.push(url);
    if (url.includes("/categories")) return jsonResponse([]);
    const page = Number(new URLSearchParams(url.split("?")[1]).get("page"));
    const items = all.slice((page - 1) * 20, page * 20);
    return jsonResponse({ items, total: 25, page, limit: 20, totalPages: 2 });
  };
  await loadPage("evidence-list.js");
  await settle();
  assert.equal(elements.get("evidence-list").children.length, 20);
  await Promise.all(sendPrintPrepare());
  assert.equal(elements.get("evidence-list").children.length, 25);
  assert.equal(elements.get("scroll-sentinel").hidden, true);
});

test("evidence-list print fails when a later page does not load", async () => {
  navType = "navigate";
  globalThis.fetch = async (url) => {
    if (url.includes("/categories")) return jsonResponse([]);
    const page = Number(new URLSearchParams(url.split("?")[1]).get("page"));
    if (page === 2) return jsonResponse({ error: "boom" }, 500);
    return jsonResponse({ items: manyItems(20), total: 25, page, limit: 20, totalPages: 2 });
  };
  await loadPage("evidence-list.js");
  await settle();
  await assert.rejects(Promise.all(sendPrintPrepare()));
});

test("evidence-list print ends when the first page is empty", async () => {
  navType = "navigate";
  globalThis.fetch = async (url) => {
    if (url.includes("/categories")) return jsonResponse([]);
    return jsonResponse({ items: [], total: 0, page: 1, limit: 20, totalPages: 0 });
  };
  await loadPage("evidence-list.js");
  await settle();
  await Promise.all(sendPrintPrepare());
  assert.equal(elements.get("empty-state").hidden, false);
});

test("responses-list prints every card, not only the first slice", async () => {
  navType = "navigate";
  let requests = 0;
  globalThis.fetch = async () => {
    requests++;
    return jsonResponse(manyItems(25));
  };
  await loadPage("responses-list.js");
  await settle();
  assert.equal(elements.get("card-grid").children.length, 20);
  await Promise.all(sendPrintPrepare());
  assert.equal(elements.get("card-grid").children.length, 25);
  assert.equal(requests, 1);
});

