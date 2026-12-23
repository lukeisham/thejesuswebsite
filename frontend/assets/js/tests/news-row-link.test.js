// news-row-link.js tests — node:test + node:assert.
// The resolver is shared by the landing page and the news list. A stored
// article URL reaches an href only when safeHref accepts it and it is an
// absolute http(s) URL; every other value falls back to the slug page (JS-6).

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

const MODULE = path.resolve(__dirname, "..", "news-row-link.js");

describe("resolveRowLink", () => {
  test("an https article URL opens externally", async () => {
    const { resolveRowLink } = await import(MODULE);
    assert.deepEqual(resolveRowLink({ news_article_url: "https://example.org/a", slug: "s" }), {
      href: "https://example.org/a",
      external: true,
    });
  });

  test("an http article URL opens externally", async () => {
    const { resolveRowLink } = await import(MODULE);
    assert.deepEqual(resolveRowLink({ news_article_url: "http://example.org/a", slug: "s" }), {
      href: "http://example.org/a",
      external: true,
    });
  });

  test("a URL with surrounding whitespace is trimmed before it is used", async () => {
    const { resolveRowLink } = await import(MODULE);
    assert.deepEqual(resolveRowLink({ news_article_url: "  https://example.org/a  ", slug: "s" }), {
      href: "https://example.org/a",
      external: true,
    });
  });

  test("a javascript: URL falls back to the slug page, not external", async () => {
    const { resolveRowLink } = await import(MODULE);
    assert.deepEqual(resolveRowLink({ news_article_url: "javascript:alert(1)", slug: "my slug" }), {
      href: "/news-and-blog/news/my%20slug",
      external: false,
    });
  });

  test("a relative URL falls back to the slug page, not external", async () => {
    const { resolveRowLink } = await import(MODULE);
    assert.deepEqual(resolveRowLink({ news_article_url: "/x", slug: "abc" }), {
      href: "/news-and-blog/news/abc",
      external: false,
    });
  });

  test("a missing URL falls back to the slug page", async () => {
    const { resolveRowLink } = await import(MODULE);
    assert.equal(resolveRowLink({ slug: "abc" }).href, "/news-and-blog/news/abc");
  });

  test("a missing slug still gives the news path, never an empty href", async () => {
    const { resolveRowLink } = await import(MODULE);
    assert.deepEqual(resolveRowLink({}), { href: "/news-and-blog/news/", external: false });
  });
});

describe("resolveArchiveHref", () => {
  test("links an http(s) copy and nothing else", async () => {
    const { resolveArchiveHref } = await import(MODULE);
    const copy = "https://web.archive.org/web/20200101000000/https://example.org/a";
    assert.equal(resolveArchiveHref({ news_article_archive_url: copy }), copy);
    assert.equal(resolveArchiveHref({ news_article_archive_url: "javascript:alert(1)" }), "");
    assert.equal(resolveArchiveHref({ news_article_archive_url: null }), "");
  });
});
