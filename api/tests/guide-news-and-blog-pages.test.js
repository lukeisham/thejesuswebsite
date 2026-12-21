// Guide test for setup/ARCHITECTURE/news-and-blog-pages.md ("Cross-module behaviour", rows 1 to 4).
//
// This file does not test behaviour. It reads source files as text and fails
// when code breaks a rule that the guide states. The "each scan can fail" block
// feeds each check a broken copy.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const {
  read, loadersOf, idsLookedUp, missingIds, pageIdBreaks, linkPrefixes, urlPatterns, strayLinks, slugIndex, segmentRead,
} = require("./helpers/page-contract");

const GUIDE = "setup/ARCHITECTURE/news-and-blog-pages.md";
const SCRIPTS = ["news-list.js", "news-detail.js", "news-and-blog.js", "blog-list.js", "blog-detail.js"];
const source = (script) => read(`frontend/assets/js/${script}`);

describe(`${GUIDE} row 1: page ids`, () => {
  test("each page that loads a script has the ids it looks up", () => {
    assert.deepEqual(pageIdBreaks(SCRIPTS), [], `Rule: ${GUIDE}, row 1.`);
  });

  test("a page without one id is rejected", () => {
    const [script] = SCRIPTS;
    const [page] = loadersOf(script);
    const [id] = idsLookedUp(source(script));
    const altered = read(page).replace(`id="${id}"`, 'id="other"');
    assert.deepEqual(missingIds(source(script), altered), [id]);
  });
});

// news-list.js takes its row link from news-row-link.js and builds none itself.
const LINKING = ["news-row-link.js", "news-and-blog.js", "blog-list.js"];

describe(`${GUIDE} row 2: detail links`, () => {
  test("each detail link uses the address prefix of a content type", () => {
    for (const script of LINKING) {
      assert.ok(linkPrefixes(source(script)).length > 0, `${script}: the scan found no link. Rule: ${GUIDE}, row 2.`);
      assert.deepEqual(strayLinks(source(script), urlPatterns()), [], `${script}: a link leads to no page. Rule: ${GUIDE}, row 2.`);
    }
  });

  test("a link to an unknown prefix is rejected", () => {
    assert.deepEqual(strayLinks("`/nowhere/${encodeURIComponent(slug)}`", urlPatterns()), ["/nowhere/"]);
  });
});

// Each detail script with an address prefix under which its page is served.
const DETAILS = {
  "news-detail.js": "/news-and-blog/news/",
  "blog-detail.js": "/news-and-blog/blog/",
};

describe(`${GUIDE} row 3: slug position`, () => {
  test("each detail script reads the slug from the right path segment", () => {
    for (const [script, prefix] of Object.entries(DETAILS)) {
      assert.ok(urlPatterns().includes(prefix), `${prefix} is no content address. Rule: ${GUIDE}, row 3.`);
      assert.equal(segmentRead(source(script)), slugIndex(prefix), `${script} reads the wrong segment. Rule: ${GUIDE}, row 3.`);
    }
  });

  test("a script that reads another segment is rejected", () => {
    const [[script, prefix]] = Object.entries(DETAILS);
    const altered = source(script).replace(/getSegment\(\d\)/g, "getSegment(7)");
    assert.notEqual(segmentRead(altered), slugIndex(prefix));
  });
});

const MODEL = "api/models/news-article.model.js";

/** Columns that the article page reads and the model does not send. A file name such as "news-article.model.js" is no read. */
function unsentColumns(script, model) {
  const writable = model.match(/const WRITABLE_COLUMNS = \[([^\]]*)\]/)?.[1] ?? "";
  const sent = ["id", ...[...writable.matchAll(/'(\w+)'/g)].map((m) => m[1])];
  return [...script.matchAll(/(?<![\w-])article\.(\w+)/g)].map((m) => m[1]).filter((column) => !sent.includes(column));
}

describe(`${GUIDE} row 4: article columns`, () => {
  test("the article page reads only columns that the model sends", () => {
    const script = source("news-detail.js");
    assert.match(script, /\barticle\.news_article_title\b/, `The scan found no column. Rule: ${GUIDE}, row 4.`);
    assert.deepEqual(unsentColumns(script, read(MODEL)), [], `news-detail.js reads a column that ${MODEL} does not send. Rule: ${GUIDE}, row 4.`);
  });

  test("a read of an unknown column is rejected", () => {
    const altered = source("news-detail.js").replace("article.news_article_title", "article.title");
    assert.deepEqual(unsentColumns(altered, read(MODEL)), ["title"]);
  });
});

// ── Images ──────────────────────────────────────────────────────────────────
{
  const { DOM_ROW_BUILDERS, SHARED_ROW_CLASSES } = require("./helpers/images");

  // ── Shape: the three news-blog-row builders share their markup ───────────────

  describe(`setup/ARCHITECTURE/news-and-blog-pages.md row 5: the news-blog-row builders match`, () => {
    for (const file of DOM_ROW_BUILDERS) {
      test(`${file} writes every shared row class`, () => {
        const text = read(file);
        for (const className of SHARED_ROW_CLASSES) {
          assert.ok(
            new RegExp(`['"\` ]${className}['"\` ]`).test(text),
            `${file} does not write the class ${className}. Change the markup in all three news-blog-row builders together. Rule: setup/ARCHITECTURE/news-and-blog-pages.md, row 5.`
          );
        }
      });
    }
  });
}

// ── Pictures guide rows ─────────────────────────────────────────
{
  const fsPic = require("fs");
  const pathPic = require("path");
  const rootPic = pathPic.resolve(__dirname, "..", "..");
  const GUIDE_PIC = "setup/ARCHITECTURE/news-and-blog-pages.md";
  const FILES_PIC = {"blog": "frontend/assets/js/blog-list.js", "news": "frontend/assets/js/news-list.js", "landing": "frontend/assets/js/news-and-blog.js", "guide": "setup/ARCHITECTURE/news-and-blog-pages.md"};
  const readPic = (rel) => fsPic.readFileSync(pathPic.join(rootPic, rel), "utf8");
  const textsPic = () => Object.fromEntries(
    Object.entries(FILES_PIC).map(([key, rel]) => [key, readPic(rel)]));
  const holdsPic = (t) => (t.blog.includes("news-blog-row-thumb--empty") && t.blog.includes("hero_image") &&
    t.news.includes("news-blog-row-thumb--empty") && !t.news.includes("hero_image") &&
    t.landing.includes("news-blog-row-thumb--empty") && !t.landing.includes("hero_image") &&
    t.guide.includes("only hero exception"));
  describe(`${GUIDE_PIC} row 6: list-thumbnail placeholder, hero exception confined to the blog list`, () => {
    test("the scan finds the named files and the rule holds", () => {
      const t = textsPic();
      for (const [key, rel] of Object.entries(FILES_PIC)) {
        assert.ok(t[key].length > 0, `${rel}:1 is empty. Rule: ${GUIDE_PIC}, row 6: list-thumbnail placeholder, hero exception confined to the blog list.`);
      }
      assert.ok(holdsPic(t),
        `${Object.values(FILES_PIC)[0]}:1 breaks the rule. Rule: ${GUIDE_PIC}, row 6: list-thumbnail placeholder, hero exception confined to the blog list.`);
    });
    test("a broken copy is rejected", () => {
      const t = textsPic();
      for (const [key, from, to] of [["news", "news-blog-row-thumb--empty", "news-blog-row-thumb"]]) {
        assert.ok(t[key].includes(from),
          `${FILES_PIC[key]}:1 lacks "${from}", so the fail-proof cannot run. Rule: ${GUIDE_PIC}, row 6: list-thumbnail placeholder, hero exception confined to the blog list.`);
        assert.ok(!holdsPic({ ...t, [key]: t[key].replaceAll(from, to) }),
          `The check accepted a broken ${FILES_PIC[key]}. Rule: ${GUIDE_PIC}, row 6: list-thumbnail placeholder, hero exception confined to the blog list.`);
      }
    });
  });
}

// ── Preload of the first list request ───────────────────────────────────────
{
  const NEWS_LIST = "frontend/assets/js/news-list.js";
  const NEWS_PAGE = "frontend/news-and-blog/news/index.html";
  const PRELOAD_RE = /<link rel="preload" as="fetch" crossorigin="anonymous" href="([^"]+)"/;
  const FIRST_CALL_RE = /getNewsArticles\(\{\s*page: currentPage,\s*limit: PAGE_SIZE,?\s*\}\)/;

  /** The URL that the first getNewsArticles call requests, built as api.js builds it. `null` when the scan finds no first call. */
  function firstListHref(script) {
    if (!FIRST_CALL_RE.test(script)) return null;
    const page = script.match(/let currentPage = (\d+);/)?.[1];
    const limit = script.match(/const PAGE_SIZE = (\d+);/)?.[1];
    if (page === undefined || limit === undefined) return null;
    return `/api/news-articles?${new URLSearchParams({ page, limit }).toString()}`;
  }

  /** The href of the preload link in the news page, or `null` when the page has none. */
  function preloadHref(html) {
    return html.match(PRELOAD_RE)?.[1] ?? null;
  }

  describe(`${GUIDE} row 7: preload href equals the first list request`, () => {
    test("the preload href is the URL of the first getNewsArticles call", () => {
      const expected = firstListHref(read(NEWS_LIST));
      assert.notEqual(expected, null, `The scan found no first list call. Rule: ${GUIDE}, row 7.`);
      assert.equal(preloadHref(read(NEWS_PAGE)), expected, `${NEWS_PAGE} preload differs from the first call in ${NEWS_LIST}. Rule: ${GUIDE}, row 7.`);
    });

    test("a changed PAGE_SIZE is rejected", () => {
      const altered = read(NEWS_LIST).replace("const PAGE_SIZE = 20;", "const PAGE_SIZE = 21;");
      assert.notEqual(firstListHref(altered), preloadHref(read(NEWS_PAGE)));
    });

    test("a preload with a swapped parameter order is rejected", () => {
      const altered = read(NEWS_PAGE).replace("page=1&limit=20", "limit=20&page=1");
      assert.notEqual(preloadHref(altered), firstListHref(read(NEWS_LIST)));
    });
  });
}
