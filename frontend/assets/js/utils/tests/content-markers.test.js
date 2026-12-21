// Smoke tests for utils/content-markers.js — node:test + node:assert.
// Loads the real ES module with dynamic import() (TEST-9), as
// api/tests/excerpt.test.js does.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");

const MODULE = "../content-markers.js";

describe("parseContentBody: [fn:N] footnote markers", () => {
  test("a marker with a matching footnote becomes a superscript link with a ref id", async () => {
    const { parseContentBody } = await import(MODULE);
    const out = parseContentBody("A claim[fn:1] here.", {
      footnotes: [{ content: "Note." }],
    });
    assert.ok(
      out.includes(
        '<sup class="inline-citation"><a href="#fn-1" id="fnref-1">1</a></sup>',
      ),
      out,
    );
  });

  test("a second marker for the same number links to the note but has no id", async () => {
    const { parseContentBody } = await import(MODULE);
    const out = parseContentBody("One[fn:1] and two[fn:1].", {
      footnotes: [{ content: "Note." }],
    });
    assert.equal(out.split('id="fnref-1"').length - 1, 1);
    assert.equal(out.split('href="#fn-1"').length - 1, 2);
  });

  test("ids are tracked across paragraphs of one body", async () => {
    const { parseContentBody } = await import(MODULE);
    const out = parseContentBody("First[fn:1].\n\nSecond[fn:1].", {
      footnotes: [{ content: "Note." }],
    });
    assert.equal(out.split('id="fnref-1"').length - 1, 1);
  });

  test("a number past the end of the list renders nothing", async () => {
    const { parseContentBody } = await import(MODULE);
    const out = parseContentBody("A claim[fn:2] here.", {
      footnotes: [{ content: "Note." }],
    });
    assert.ok(!out.includes("fn:2"));
    assert.ok(!out.includes("<sup"));
  });

  test("a marker with no footnotes option renders nothing", async () => {
    const { parseContentBody } = await import(MODULE);
    const out = parseContentBody("A claim[fn:1] here.");
    assert.ok(!out.includes("<sup"));
    assert.ok(!out.includes("[fn:1]"));
  });

  test("[fn:0] renders nothing", async () => {
    const { parseContentBody } = await import(MODULE);
    const out = parseContentBody("A claim[fn:0] here.", {
      footnotes: [{ content: "Note." }],
    });
    assert.ok(!out.includes("<sup"));
  });

  test("a marker survives the markdown path", async () => {
    const { parseContentBody } = await import(MODULE);
    const out = parseContentBody("A **bold** claim[fn:1].", {
      footnotes: [{ content: "Note." }],
      useMarkdown: true,
    });
    assert.ok(out.includes('href="#fn-1"'), out);
    assert.ok(out.includes("<strong>bold</strong>"), out);
  });
});

describe("parseContentBody: existing markers still work", () => {
  test("[mla:N] and [id:N] resolve against their lists", async () => {
    const { parseContentBody } = await import(MODULE);
    const out = parseContentBody("Notes[mla:7] and badge[id:12].", {
      mlaSources: [{ id: 7, mla_book_author: "Meyers" }],
      identifiers: [{ id: 12, title: "Codex Sinaiticus" }],
    });
    assert.ok(out.includes('href="#mla-7"'), out);
    assert.ok(out.includes("Codex Sinaiticus"), out);
  });

  test("non-string input returns an empty string", async () => {
    const { parseContentBody } = await import(MODULE);
    assert.equal(parseContentBody(undefined), "");
  });
});

describe("parseContentBody: [pullquote] escaping", () => {
  const evil = "[pullquote]<img src=x onerror=1>[/pullquote]";

  test("useMarkdown without pullQuotes never emits raw HTML from a pullquote", async () => {
    const { parseContentBody } = await import(MODULE);
    const out = parseContentBody(evil, { useMarkdown: true });
    assert.ok(!out.includes("<img"), out);
    assert.ok(out.includes("&lt;img"), out);
  });

  test("useMarkdown with pullQuotes renders an aside, escaped once", async () => {
    const { parseContentBody } = await import(MODULE);
    const out = parseContentBody(evil, { useMarkdown: true, pullQuotes: true });
    assert.ok(
      out.includes('<aside class="pull-quote">&lt;img src=x onerror=1&gt;</aside>'),
      out,
    );
  });

  test("a quote character in a blog pullquote is escaped once", async () => {
    const { parseContentBody } = await import(MODULE);
    const out = parseContentBody('[pullquote]He said "hi" & left[/pullquote]', {
      useMarkdown: true,
      pullQuotes: true,
    });
    assert.ok(
      out.includes('<aside class="pull-quote">He said &quot;hi&quot; &amp; left</aside>'),
      out,
    );
  });

  test("without markdown, a pullquote is still escaped once", async () => {
    const { parseContentBody } = await import(MODULE);
    const out = parseContentBody(evil, { pullQuotes: true });
    assert.equal(out, '<aside class="pull-quote">&lt;img src=x onerror=1&gt;</aside>');
  });
});

describe("parseContentBody: identifier link URL", () => {
  test("an https external_url becomes a link", async () => {
    const { parseContentBody } = await import(MODULE);
    const out = parseContentBody("Badge[id:12].", {
      identifiers: [{ id: 12, title: "Codex", external_url: "https://example.org/codex" }],
    });
    assert.ok(out.includes('href="https://example.org/codex"'), out);
  });

  test("a javascript: external_url leaves the badge without a link", async () => {
    const { parseContentBody } = await import(MODULE);
    const out = parseContentBody("Badge[id:12].", {
      identifiers: [{ id: 12, title: "Codex", external_url: "javascript:alert(1)" }],
    });
    assert.ok(out.includes("Codex"), out);
    assert.ok(!out.includes("href="), out);
  });
});

describe("parseContentBody: [figure] size", () => {
  test("a shortcode size sets the shape of the box on the tag", async () => {
    const { parseContentBody } = await import(MODULE);
    const out = parseContentBody('[figure src="/a.webp" size="1440x810"]');
    assert.ok(out.includes('width="720" height="405"'), out);
  });
});

describe("parseContentBody: [figure] alt, caption and credit", () => {
  test("a stored alt and credit render, credit on its own line", async () => {
    const { parseContentBody } = await import(MODULE);
    const out = parseContentBody(
      '[figure src="/a.webp" caption="A <stone>" alt="Stone & soil" credit="Photo: X" align="left" size="800x600"]',
    );
    assert.ok(out.includes('<figure class="figure-align-left">'), out);
    assert.ok(out.includes('alt="Stone &amp; soil"'), out);
    assert.ok(
      out.includes(
        '<figcaption><span class="figure-caption">A &lt;stone&gt;</span><span class="figure-credit">Photo: X</span></figcaption>',
      ),
      out,
    );
  });

  test("an explicitly blank alt wins over the caption", async () => {
    const { parseContentBody } = await import(MODULE);
    const out = parseContentBody(
      '[figure src="/a.webp" caption="Cap" alt="" credit=""]',
    );
    assert.ok(out.includes('alt=""'), out);
    assert.ok(!out.includes("figure-credit"), out);
  });

  test("an old figure with no alt attribute falls back to its caption", async () => {
    const { parseContentBody } = await import(MODULE);
    const out = parseContentBody('[figure src="/a.webp" caption="Old cap"]');
    assert.ok(out.includes('alt="Old cap"'), out);
    assert.ok(out.includes(">Old cap</span>"), out);
  });

  test("a credit with no caption still gets a caption line", async () => {
    const { parseContentBody } = await import(MODULE);
    const out = parseContentBody(
      '[figure src="/a.webp" alt="Alt" credit="Photo: X"]',
    );
    assert.ok(
      out.includes(
        '<figcaption><span class="figure-credit">Photo: X</span></figcaption>',
      ),
      out,
    );
  });

  test("the new grammar survives the markdown path", async () => {
    const { parseContentBody } = await import(MODULE);
    const out = parseContentBody(
      'Before.\n\n[figure src="/a.webp" caption="Cap" alt="Alt" credit="Photo: X"]\n\nAfter.',
      { useMarkdown: true },
    );
    assert.ok(out.includes('alt="Alt"'), out);
    assert.ok(out.includes('<span class="figure-credit">Photo: X</span>'), out);
    assert.ok(!out.includes("[figure"), out);
  });
});

describe("parseContentBody: manuscript [id:N] mentions", () => {
  const published = {
    id: 42,
    title: "Generic title that must not win",
    manuscript_title: "Codex Sinaiticus",
    manuscript_number: "א01",
    manuscript_location: "(British Library, London, United Kingdom)",
    external_url: "https://example.org/sinaiticus",
    published_draft: 1,
  };

  test("a published manuscript badge links same-tab to its entry by common name", async () => {
    const { parseContentBody } = await import(MODULE);
    const out = parseContentBody("See the codex[id:42].", {
      identifiers: [published],
    });
    assert.ok(
      out.includes(
        'href="/resources/manuscripts.html#manuscript-42" class="identifier-link"',
      ),
      out,
    );
    assert.ok(out.includes("Codex Sinaiticus"), out);
    assert.ok(!out.includes("Generic title"), out);
    assert.ok(!out.includes('target="_blank"'), out);
    assert.ok(!out.includes("icon-external-link"), out);
    assert.ok(
      out.includes(
        'aria-label="Codex Sinaiticus — manuscript entry on the Manuscripts page"',
      ),
      out,
    );
  });

  test("a technical-only manuscript falls back to its technical name", async () => {
    const { parseContentBody } = await import(MODULE);
    const out = parseContentBody("See it[id:43].", {
      identifiers: [
        { ...published, id: 43, manuscript_title: null, title: "Generic" },
      ],
    });
    assert.ok(out.includes("#manuscript-43"), out);
    assert.ok(out.includes("א01"), out);
    assert.ok(!out.includes("Generic"), out);
  });

  test("a draft manuscript renders its label unlinked", async () => {
    const { parseContentBody } = await import(MODULE);
    const out = parseContentBody("See it[id:44].", {
      identifiers: [{ ...published, id: 44, published_draft: 0 }],
    });
    assert.ok(out.includes("Codex Sinaiticus"), out);
    assert.ok(!out.includes("href="), out);
  });

  test("a non-manuscript identifier still links externally by its title", async () => {
    const { parseContentBody } = await import(MODULE);
    const out = parseContentBody("See it[id:45].", {
      identifiers: [
        {
          id: 45,
          title: "Pilate Stone",
          iaa_number: "IAA 1961-529",
          external_url: "https://example.org/pilate",
          published_draft: 1,
        },
      ],
    });
    assert.ok(out.includes('href="https://example.org/pilate"'), out);
    assert.ok(out.includes('target="_blank"'), out);
    assert.ok(out.includes("icon-external-link"), out);
    assert.ok(out.includes("Pilate Stone"), out);
  });

  test("an absent [id:N] still renders nothing", async () => {
    const { parseContentBody } = await import(MODULE);
    const out = parseContentBody("See it[id:99].", {
      identifiers: [published],
    });
    assert.ok(!out.includes("inline-identifier"), out);
    assert.ok(!out.includes("[id:99]"), out);
  });
});

describe("parseContentBody: dual-read by declared format", () => {
  const document = {
    version: 1,
    blocks: [
      {
        type: "heading",
        level: 1,
        content: [
          { type: "text", text: "Head" },
          { type: "mla", sourceId: 7 },
        ],
      },
      {
        type: "paragraph",
        content: [{ type: "text", text: "Body <text>." }],
      },
    ],
  };
  const mlaSources = [{ id: 7, mla_book_author: "Wright" }];

  test("a document body renders through the document renderer, markers in headings included", async () => {
    const { parseContentBody } = await import(MODULE);
    const out = parseContentBody(JSON.stringify(document), {
      format: "document",
      mlaSources,
      useMarkdown: true,
    });
    assert.ok(out.includes('<h2>Head'), out);
    assert.ok(out.includes('<a href="#mla-7">Wright</a>'), out);
    assert.ok(out.includes("<p>Body &lt;text&gt;.</p>"), out);
  });

  test("a markdown body keeps the marker path", async () => {
    const { parseContentBody } = await import(MODULE);
    const out = parseContentBody("Claim[mla:7].", {
      format: "markdown",
      mlaSources,
      useMarkdown: true,
    });
    assert.ok(out.includes('<a href="#mla-7">Wright</a>'), out);
  });

  test("format is never guessed: document JSON without the marker is not rendered as a document", async () => {
    const { parseContentBody } = await import(MODULE);
    const out = parseContentBody(JSON.stringify(document), { mlaSources });
    assert.ok(!out.includes("<h2>"), out);
  });

  test("a document marker on non-document text renders nothing, not markdown", async () => {
    const { parseContentBody } = await import(MODULE);
    assert.equal(
      parseContentBody("## Not a document", { format: "document" }),
      "",
    );
  });
});

describe("parseContentBody: verse references (ESV guide row 10)", () => {
  test("a markdown body with a verse gets one esv.org link", async () => {
    const { parseContentBody } = await import(MODULE);
    const out = parseContentBody("Read John 3:16 today.");
    assert.equal(out.match(/<a href="https:\/\/www\.esv\.org\/John\+3:16\/"/g).length, 1);
  });

  test("a verse in a figure caption stays plain", async () => {
    const { parseContentBody } = await import(MODULE);
    const out = parseContentBody('[figure src="/a.webp" caption="John 3:16" size="1440x810"]');
    assert.ok(out.includes('<figcaption><span class="figure-caption">John 3:16</span></figcaption>'), out);
    assert.ok(!out.includes("esv.org"), out);
  });

  test("a verse in a raw body is escaped and linked once", async () => {
    const { parseContentBody } = await import(MODULE);
    const out = parseContentBody("<b>John 3:16</b> & Psalm 23");
    assert.ok(out.includes("&lt;b&gt;"), out);
    assert.equal(out.split("esv.org").length - 1, 1);
  });
});
