import { test, describe } from "node:test";
import assert from "node:assert/strict";
import {
  buildManuscriptItemHtml,
  createManuscriptPager,
  formatManuscriptMeta,
  parseManuscriptAnchor,
  shouldOpenPrimaryWebpage,
  manuscriptFilterParams,
  validManuscriptLinks,
} from "../assets/js/manuscripts.js";
import { getManuscripts } from "../assets/js/api.js";

const entry = {
  id: 7,
  common_name: "Codex Sinaiticus",
  technical_name: "א01",
  date_display: "c. 330–360 AD",
  date_start_year: 330,
  date_end_year: 360,
  location: "(British Library, London, United Kingdom)",
  description: "A fourth-century codex.",
  links: [
    { label: "Codex Sinaiticus Project", url: "https://codexsinaiticus.org/" },
    { label: "British Library", url: "https://www.bl.uk/" },
  ],
};

describe("manuscript row building", () => {
  test("common name comes before technical name, with anchor id and ordinal", () => {
    const html = buildManuscriptItemHtml(entry, 12);
    assert.ok(html.includes('id="manuscript-7"'), html);
    assert.ok(html.includes('<span class="resource-ordinal">12</span>'), html);
    assert.ok(
      html.indexOf("Codex Sinaiticus") < html.indexOf("א01"),
      html,
    );
    assert.ok(
      html.includes(
        "א01 · c. 330–360 AD · (British Library, London, United Kingdom)",
      ),
      html,
    );
    assert.ok(html.includes("A fourth-century codex."), html);
  });

  test("the entry has three text lines: name, technical/date/location, description", () => {
    const html = buildManuscriptItemHtml(entry, 1);
    const order = [
      'class="resource-title manuscript-name"',
      'class="manuscript-meta"',
      'class="resource-description manuscript-description"',
    ].map((marker) => html.indexOf(marker));
    assert.ok(order.every((position) => position !== -1), html);
    assert.ok(order[0] < order[1] && order[1] < order[2], html);
    assert.equal(html.match(/class="manuscript-meta"/g).length, 1, html);
    assert.ok(!html.includes("manuscript-technical"), html);
  });

  test("a listed type adds its class, and any other adds none", () => {
    const typed = buildManuscriptItemHtml({ ...entry, type: "codex" }, 1);
    assert.ok(typed.includes("manuscript-item--codex"), typed);
    for (const type of [null, "vellum"]) {
      const html = buildManuscriptItemHtml({ ...entry, type }, 1);
      assert.ok(!/manuscript-item--(codex|dead|papyrus|commentary|scroll|vellum)/.test(html), html);
    }
  });

  test("webpage links are labelled, external and carry rel", () => {
    const html = buildManuscriptItemHtml(entry, 1);
    assert.ok(
      html.includes(
        'href="https://codexsinaiticus.org/"\n                target="_blank"\n                rel="noopener noreferrer"',
      ) || html.includes('href="https://codexsinaiticus.org/"'),
      html,
    );
    assert.equal(html.match(/target="_blank"/g).length, 2);
    assert.equal(html.match(/rel="noopener noreferrer"/g).length, 2);
    assert.ok(html.includes("British Library</a"), html);
    assert.ok(
      html.includes('data-primary-url="https://codexsinaiticus.org/"'),
      html,
    );
    assert.ok(html.includes("manuscript-item--clickable"), html);
  });

  test("technical name stands alone when there is no common name", () => {
    const html = buildManuscriptItemHtml(
      { ...entry, common_name: null },
      1,
    );
    assert.equal(html.split("א01").length - 1, 1, html);
    assert.ok(!html.includes("manuscript-technical"), html);
  });

  test("the second line joins technical name, date and location without dangling separators", () => {
    assert.equal(
      formatManuscriptMeta({
        common_name: "Codex Sinaiticus",
        technical_name: "א01",
        date_display: "c. 200 AD",
        location: null,
      }),
      "א01 · c. 200 AD",
    );
    assert.equal(
      formatManuscriptMeta({ date_display: "c. 200 AD", location: null }),
      "c. 200 AD",
    );
    assert.equal(
      formatManuscriptMeta({
        common_name: "Codex Sinaiticus",
        technical_name: "א01",
        date_display: null,
        location: "(Rome, Italy)",
      }),
      "א01 · Date unknown · (Rome, Italy)",
    );
    assert.equal(
      formatManuscriptMeta({ date_display: "  ", location: "" }),
      "Date unknown",
    );
  });

  test("only http and https webpages render, and the first valid one is primary", () => {
    const html = buildManuscriptItemHtml(
      {
        ...entry,
        links: [
          { label: "Bad", url: "javascript:alert(1)" },
          { label: "Relative", url: "/local" },
          { label: "Good", url: "https://example.org/good" },
        ],
      },
      1,
    );
    assert.ok(!html.includes("javascript:"), html);
    assert.ok(!html.includes("Relative"), html);
    assert.ok(
      html.includes('data-primary-url="https://example.org/good"'),
      html,
    );
  });

  test("an entry with no webpage is not clickable", () => {
    const html = buildManuscriptItemHtml({ ...entry, links: [] }, 1);
    assert.ok(!html.includes("data-primary-url"), html);
    assert.ok(!html.includes("manuscript-item--clickable"), html);
    assert.ok(!html.includes("<a "), html);
  });

  test("stored text is escaped", () => {
    const html = buildManuscriptItemHtml(
      {
        ...entry,
        common_name: '<img src=x onerror="1">',
        description: "<script>alert(1)</script>",
        links: [{ label: "<b>Label</b>", url: "https://example.org/" }],
      },
      1,
    );
    assert.ok(!html.includes("<img"), html);
    assert.ok(!html.includes("<script>"), html);
    assert.ok(html.includes("&lt;b&gt;Label&lt;/b&gt;"), html);
  });
});

describe("library ID links", () => {
  test("typed webpages come first, then a link for each good ID", () => {
    const urls = validManuscriptLinks({ ...entry, csntm_id: "MNTGRCGA01", dss_id: "Mas 1h-1" }).map((l) => l.url);
    assert.deepEqual(urls, [
      "https://codexsinaiticus.org/",
      "https://www.bl.uk/",
      "https://collections.csntm.org/manuscripts/MNTGRCGA01",
      "https://www.deadseascrolls.org.il/explore-the-archive/manuscript/Mas%201h-1",
    ]);
  });

  test("a value in another shape gives no link", () => {
    assert.deepEqual(validManuscriptLinks({ csntm_id: "javascript:alert(1)", dss_id: "4Q521" }), []);
  });
});

describe("whole-entry click", () => {
  const primaryUrl = "https://example.org/";

  test("a plain click on the entry opens the primary webpage", () => {
    assert.equal(
      shouldOpenPrimaryWebpage({ primaryUrl, clickedLink: false }),
      true,
    );
  });

  test("clicking a labelled link, selecting text, or no webpage does not", () => {
    assert.equal(
      shouldOpenPrimaryWebpage({ primaryUrl, clickedLink: true }),
      false,
    );
    assert.equal(
      shouldOpenPrimaryWebpage({
        primaryUrl,
        clickedLink: false,
        selectionText: "Sinaiticus",
      }),
      false,
    );
    assert.equal(
      shouldOpenPrimaryWebpage({ primaryUrl: "", clickedLink: false }),
      false,
    );
    assert.equal(
      shouldOpenPrimaryWebpage({
        primaryUrl,
        clickedLink: false,
        button: 1,
      }),
      false,
    );
  });
});

describe("manuscript anchor", () => {
  test("only a manuscript fragment parses to an id", () => {
    assert.equal(parseManuscriptAnchor("#manuscript-42"), 42);
    assert.equal(parseManuscriptAnchor("#manuscript-"), null);
    assert.equal(parseManuscriptAnchor("#manuscript-abc"), null);
    assert.equal(parseManuscriptAnchor("#other-42"), null);
    assert.equal(parseManuscriptAnchor(""), null);
  });
});

function fakeFetchPage(total, calls) {
  return async (page, limit) => {
    calls.push(page);
    const start = (page - 1) * limit;
    const items = Array.from(
      { length: Math.max(0, Math.min(limit, total - start)) },
      (_, i) => ({ id: start + i + 1 }),
    );
    return {
      data: {
        items,
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
      error: null,
    };
  };
}

describe("manuscript pager", () => {
  test("ordinals continue across batches of 30", async () => {
    const calls = [];
    const seen = [];
    const pager = createManuscriptPager({
      fetchPage: fakeFetchPage(65, calls),
      onBatch: (entries) => seen.push(...entries),
    });

    await pager.loadNext();
    await pager.loadNext();
    const last = await pager.loadNext();

    assert.deepEqual(calls, [1, 2, 3]);
    assert.equal(seen.length, 65);
    assert.equal(seen[30].ordinal, 31);
    assert.equal(seen[64].ordinal, 65);
    assert.equal(last.status, "done");
    assert.equal(pager.hasMore, false);
  });

  test("an anchor beyond the first batch loads until found, including the bottom", async () => {
    const calls = [];
    const pager = createManuscriptPager({
      fetchPage: fakeFetchPage(65, calls),
    });

    const result = await pager.loadUntil(65);

    assert.equal(result.status, "found");
    assert.deepEqual(calls, [1, 2, 3]);
    assert.equal(pager.hasLoaded(65), true);
  });

  test("an unknown anchor stops after the last batch", async () => {
    const calls = [];
    const pager = createManuscriptPager({
      fetchPage: fakeFetchPage(65, calls),
    });

    const result = await pager.loadUntil(999);

    assert.equal(result.status, "not-found");
    assert.deepEqual(calls, [1, 2, 3]);
  });

  test("loadAll fetches every remaining batch once, for printing", async () => {
    const calls = [];
    const pager = createManuscriptPager({
      fetchPage: fakeFetchPage(65, calls),
    });

    await pager.loadNext();
    const result = await pager.loadAll();

    assert.equal(result.status, "done");
    assert.deepEqual(calls, [1, 2, 3]);
    assert.equal(pager.loadedCount, 65);
  });

  test("loadAll stops at a failed batch", async () => {
    const pager = createManuscriptPager({
      fetchPage: async () => ({ data: null, error: "offline" }),
    });

    const result = await pager.loadAll();

    assert.equal(result.status, "error");
    assert.equal(pager.loadedCount, 0);
  });

  test("a failed batch is retried as the same page", async () => {
    const calls = [];
    let failuresLeft = 1;
    const pager = createManuscriptPager({
      fetchPage: async (page, limit) => {
        if (failuresLeft > 0) {
          failuresLeft -= 1;
          calls.push(page);
          return { data: null, error: "Network error" };
        }
        return fakeFetchPage(5, calls)(page, limit);
      },
    });

    const failed = await pager.loadNext();
    const retried = await pager.loadNext();

    assert.equal(failed.status, "error");
    assert.equal(retried.status, "done");
    assert.deepEqual(calls, [1, 1]);
    assert.equal(pager.loadedCount, 5);
  });

  test("an empty list finishes without loading for ever", async () => {
    const calls = [];
    const pager = createManuscriptPager({
      fetchPage: fakeFetchPage(0, calls),
    });

    const result = await pager.loadUntil(1);

    assert.equal(result.status, "not-found");
    assert.deepEqual(calls, [1]);
    assert.equal(pager.total, 0);
  });
});

describe("manuscriptFilterParams", () => {
  const choice = { type: "papyrus", years: "101,200", location: " Town ", minCitations: "2" };

  test("sends only the value of the chosen mode", () => {
    assert.deepEqual(manuscriptFilterParams({ ...choice, mode: "all" }), {});
    assert.deepEqual(manuscriptFilterParams({ ...choice, mode: "type" }), { type: "papyrus" });
    assert.deepEqual(manuscriptFilterParams({ ...choice, mode: "date" }), { from_year: "101", to_year: "200" });
    assert.deepEqual(manuscriptFilterParams({ ...choice, mode: "location" }), { location: "Town" });
    assert.deepEqual(manuscriptFilterParams({ ...choice, mode: "cited" }), { min_citations: "2" });
  });

  test("an empty or unusable value filters nothing", () => {
    assert.deepEqual(manuscriptFilterParams({ mode: "location", location: "  " }), {});
    assert.deepEqual(manuscriptFilterParams({ mode: "cited", minCitations: "0" }), {});
  });
});

describe("getManuscripts", () => {
  test("it asks the manuscripts endpoint for one page and never throws", async () => {
    const savedFetch = globalThis.fetch;
    const urls = [];
    try {
      globalThis.fetch = async (url) => {
        urls.push(url);
        return {
          ok: true,
          status: 200,
          json: async () => ({
            items: [],
            total: 0,
            page: 2,
            limit: 30,
            totalPages: 0,
          }),
        };
      };
      const { data, error } = await getManuscripts({ page: 2, limit: 30 });
      assert.equal(error, null);
      assert.equal(data.page, 2);
      assert.deepEqual(urls, ["/api/manuscripts?page=2&limit=30"]);

      globalThis.fetch = async () => {
        throw new Error("offline");
      };
      const failed = await getManuscripts();
      assert.equal(failed.data, null);
      assert.equal(failed.error, "offline");
    } finally {
      globalThis.fetch = savedFetch;
    }
  });
});
