// Smoke tests for utils/rich-text.js — node:test + node:assert.
// Loads the real ES module with dynamic import() (TEST-9).

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");

const MODULE = "../rich-text.js";
const text = (value, marks) => ({ type: "text", text: value, ...(marks ? { marks } : {}) });
const para = (...content) => ({ type: "paragraph", content });
const doc = (...blocks) => ({ version: 1, blocks });

describe("utils/rich-text rendering", () => {
  test("paragraph, heading levels, pull quote, blockquote and lists", async () => {
    const { renderRichText } = await import(MODULE);
    const html = renderRichText(doc(
      para(text("Opening.")),
      { type: "heading", level: 1, content: [text("Section")] },
      { type: "heading", level: 2, content: [text("Part")] },
      { type: "pullQuote", content: [text("Quoted.")] },
      { type: "blockquote", content: [para(text("Cited words."))] },
      { type: "bulletList", items: [[text("One")], [text("Two")]] },
      { type: "orderedList", start: 3, items: [[text("Three")]] },
    ));
    assert.ok(html.includes("<p>Opening.</p>"), html);
    assert.ok(html.includes("<h2>Section</h2>"), html);
    assert.ok(html.includes("<h3>Part</h3>"), html);
    assert.ok(html.includes('<aside class="pull-quote">Quoted.</aside>'), html);
    assert.ok(html.includes("<blockquote><p>Cited words.</p></blockquote>"), html);
    assert.ok(html.includes("<ul><li>One</li><li>Two</li></ul>"), html);
    assert.ok(html.includes('<ol start="3"><li>Three</li></ol>'), html);
  });

  test("a paragraph of only bold text is marked bold-line; a mixed one is not", async () => {
    const { renderRichText } = await import(MODULE);
    const bold = [{ type: "bold" }];
    const subheading = renderRichText(doc(para(text("Subheading", bold))));
    assert.equal(subheading, '<p class="bold-line"><strong>Subheading</strong></p>');
    const spaced = renderRichText(doc(para(text("One", bold), text(" "), text("Two", bold))));
    assert.ok(spaced.startsWith('<p class="bold-line">'), spaced);
    const broken = renderRichText(doc(para(text("Break", bold), { type: "hardBreak" })));
    assert.equal(broken, '<p class="bold-line"><strong>Break</strong></p>');
    const onlyBreak = renderRichText(doc(para({ type: "hard-break" })));
    assert.equal(onlyBreak, "<p></p>");
    const middle = renderRichText(doc(para(text("Plain "), text("bold", bold), text(" plain"))));
    assert.equal(middle, "<p>Plain <strong>bold</strong> plain</p>");
    assert.ok(!middle.includes("bold-line"), middle);
    const leading = renderRichText(doc(para(text("Bold", bold), text(" then plain"))));
    assert.ok(!leading.includes("bold-line"), leading);
    const empty = renderRichText(doc(para()));
    assert.equal(empty, "<p></p>");
  });

  test("marks wrap escaped text; an unsafe link renders unlinked", async () => {
    const { renderRichText } = await import(MODULE);
    const html = renderRichText(doc(para(
      text("<b>bold</b>", [{ type: "bold" }, { type: "italic" }]),
      text("marked", [{ type: "highlight" }]),
      text("safe", [{ type: "link", href: "https://example.org/x" }]),
      text("unsafe", [{ type: "link", href: "javascript:alert(1)" }]),
      { type: "hardBreak" },
      text("next line"),
    )));
    assert.ok(html.includes("<strong><em>&lt;b&gt;bold&lt;/b&gt;</em></strong>"), html);
    assert.ok(html.includes('<span class="text-highlight">marked</span>'), html);
    assert.ok(html.includes('<a href="https://example.org/x" rel="noopener noreferrer">safe</a>'), html);
    assert.ok(!html.includes("javascript:"), html);
    assert.ok(html.includes("unsafe<br>next line"), html);
  });

  test("atomic MLA, identifier and footnote nodes resolve against linked rows", async () => {
    const { renderRichText, collectRichTextFootnotes } = await import(MODULE);
    const body = doc(para(
      text("Claim"),
      { type: "mla", sourceId: 7 },
      { type: "identifier", identifierId: 9 },
      { type: "footnote", text: "First note." },
      text(" again"),
      { type: "footnote", text: "First note." },
      { type: "mla", sourceId: 404 },
      { type: "identifier", identifierId: 404 },
    ));
    const options = {
      mlaSources: [{ id: 7, mla_book_author: "Wright" }],
      identifiers: [{ id: 9, title: "IAA 1", external_url: "https://example.org/iaa" }],
    };
    const html = renderRichText(body, options);
    assert.ok(html.includes('<a href="#mla-7">Wright</a>'), html);
    assert.ok(html.includes('<span class="inline-identifier">IAA 1</span>'), html);
    assert.ok(html.includes('<a href="#fn-1" id="fnref-1">1</a>'), html);
    assert.ok(html.includes('<a href="#fn-2" id="fnref-2">2</a>'), html);
    assert.ok(!html.includes("404"), html);
    // Repeat text is a second note, numbered where it stands.
    assert.deepEqual(collectRichTextFootnotes(body), [
      { content: "First note." },
      { content: "First note." },
    ]);
    const parenthetical = renderRichText(body, {
      ...options,
      citationStyle: "parenthetical",
    });
    assert.ok(parenthetical.includes("(Wright)"), parenthetical);
  });

  test("figure alt, caption, credit, alignment, size and Fig. numbering", async () => {
    const { renderRichText } = await import(MODULE);
    const html = renderRichText(doc(
      {
        type: "figure", pictureId: 3, src: "/uploads/a.jpg",
        caption: "A <stone>", alt: "Stone & soil", credit: "Photo: X",
        align: "left", size: "800x600",
      },
      { type: "figure", src: "/uploads/b.jpg", caption: "", alt: "", credit: "", align: null, size: null },
      { type: "figure", src: "https://example.org/hot.jpg", alt: "hot" },
      { type: "figure", src: "/uploads/c.svg", alt: "svg" },
    ));
    assert.ok(html.includes('<figure class="figure-align-left">'), html);
    assert.ok(html.includes('alt="Stone &amp; soil"'), html);
    // Caption on the number line, credit on its own line below it.
    assert.ok(
      html.includes(
        '<figcaption><span class="fig-number">Fig. 1</span> — <span class="figure-caption">A &lt;stone&gt;</span><span class="figure-credit">Photo: X</span></figcaption>',
      ),
      html,
    );
    assert.ok(html.includes('<span class="fig-number">Fig. 2</span>'), html);
    assert.ok(!html.includes("hot.jpg") && !html.includes("c.svg"), html);
  });

  test("a figure node with no alt renders blank alt, never its caption", async () => {
    const { renderRichText } = await import(MODULE);
    const html = renderRichText(doc(
      { type: "figure", src: "/uploads/a.jpg", caption: "Cap only" },
      { type: "figure", src: "/uploads/b.jpg", caption: "Cap", alt: "", credit: "Photo: Y" },
    ));
    assert.ok(html.includes('src="/uploads/a.jpg" alt=""'), html);
    assert.ok(html.includes('src="/uploads/b.jpg" alt=""'), html);
    assert.ok(
      html.includes(
        '<span class="fig-number">Fig. 2</span> — <span class="figure-caption">Cap</span><span class="figure-credit">Photo: Y</span>',
      ),
      html,
    );
  });

  test("video is click-to-play and a bad id renders nothing", async () => {
    const { renderRichText } = await import(MODULE);
    const html = renderRichText(doc(
      { type: "video", videoId: "abc_DEF-123", title: "A <talk>" },
      { type: "video", videoId: "nope", title: "Bad" },
    ));
    assert.ok(html.includes('data-video-id="abc_DEF-123"'), html);
    assert.ok(html.includes("Play video: A &lt;talk&gt;"), html);
    assert.ok(!html.includes("youtube"), html);
    assert.ok(!html.includes("Bad"), html);
  });

  test("table header, alignment, widths and spans", async () => {
    const { renderRichText } = await import(MODULE);
    const cell = (value, extra = {}) => ({ content: [para(text(value))], ...extra });
    const html = renderRichText(doc({
      type: "table",
      rows: [
        [cell("Name", { header: true, colwidth: 30 }), cell("Count", { header: true, align: "right" })],
        [cell("Wide", { colspan: 2, align: "center" })],
        [cell("Tall", { rowspan: 2 }), cell("1")],
      ],
    }));
    assert.ok(html.includes('class="content-table content-table--fixed"'), html);
    assert.ok(html.includes('<th style="width:30%">Name</th>'), html);
    assert.ok(html.includes('<th style="text-align:right">Count</th>'), html);
    assert.ok(html.includes('<td colspan="2" style="text-align:center">Wide</td>'), html);
    assert.ok(html.includes('<td rowspan="2">Tall</td>'), html);
    assert.ok(html.includes("<thead>") && html.includes("<tbody>"), html);
  });

  test("array colwidth sums its spanned columns: percent at most 100, else pixels", async () => {
    const { renderRichText } = await import(MODULE);
    const cell = (value, extra = {}) => ({ content: [para(text(value))], ...extra });
    const html = renderRichText(doc({
      type: "table",
      rows: [
        // Converter percentages: one width per spanned column.
        [cell("Wide", { header: true, colspan: 2, colwidth: [50, 25] }),
         cell("Rest", { header: true, colwidth: [25] })],
        // Editor pixels for the same span sum past 100.
        [cell("Pixels", { colspan: 2, colwidth: [120.4, 80.4] }), cell("Side", { colwidth: [160] })],
        // Scalar and string widths keep their old reading; a bad array
        // renders no width rather than a guessed one.
        [cell("Scalar", { colwidth: 30 }), cell("String", { colwidth: "140px" }),
         cell("Bad", { colwidth: [0] })],
      ],
    }));
    assert.ok(html.includes('class="content-table content-table--fixed"'), html);
    assert.ok(html.includes('<th colspan="2" style="width:75%">Wide</th>'), html);
    assert.ok(html.includes('<th style="width:25%">Rest</th>'), html);
    assert.ok(html.includes('<td colspan="2" style="width:201px">Pixels</td>'), html);
    assert.ok(html.includes('<td style="width:160px">Side</td>'), html);
    assert.ok(html.includes('<td style="width:30%">Scalar</td>'), html);
    assert.ok(html.includes('<td style="width:140px">String</td>'), html);
    assert.ok(html.includes("<td>Bad</td>"), html);
  });

  test("unknown node renders nothing and warns, never raw", async () => {
    const { renderRichText } = await import(MODULE);
    const warnings = [];
    const original = console.warn;
    console.warn = (...args) => warnings.push(args.join(" "));
    try {
      const html = renderRichText(doc(
        { type: "rawHtml", html: "<script>x</script>" },
        para(text("kept"), { type: "embed", html: "<b>y</b>" }),
      ));
      assert.equal(html, "<p>kept</p>");
      assert.equal(warnings.length, 2);
    } finally {
      console.warn = original;
    }
  });

  test("a non-document or wrong version renders nothing", async () => {
    const { renderRichText, parseRichTextDocument } = await import(MODULE);
    assert.equal(renderRichText("## Heading, not a document"), "");
    assert.equal(renderRichText({ version: 2, blocks: [] }), "");
    assert.deepEqual(
      parseRichTextDocument(JSON.stringify(doc(para(text("x"))))),
      doc(para(text("x"))),
    );
  });

  test("plain text and figure extraction", async () => {
    const { richTextPlainText, extractRichTextFigures } = await import(MODULE);
    const body = doc(
      para(text("Words"), { type: "footnote", text: "Note text." }),
      { type: "figure", src: "/uploads/a.jpg", caption: "Caption", alt: "Alt", credit: "Credit" },
      { type: "bulletList", items: [[text("Item")]] },
    );
    const plain = richTextPlainText(body);
    assert.ok(plain.includes("WordsNote text."), plain);
    assert.ok(plain.includes("Caption — Credit"), plain);
    assert.ok(plain.includes("Item"), plain);
    assert.ok(!plain.includes("<"), plain);
    const { figures, document: cleaned } = extractRichTextFigures(body);
    assert.equal(figures.length, 1);
    assert.equal(cleaned.blocks.length, 2);
  });

  test("bodyFromRecord reads the document value and plain shadow", async () => {
    const { bodyFromRecord } = await import(MODULE);
    const record = {
      body: '{"version":1,"blocks":[]}',
      essay_content_plain: "Words.",
    };
    assert.deepEqual(bodyFromRecord(record, "essay_content", ["body"]), {
      value: '{"version":1,"blocks":[]}',
      plain: "Words.",
    });
    assert.deepEqual(bodyFromRecord({}, "essay_content", ["body"]), {
      value: null,
      plain: null,
    });
    assert.deepEqual(
      bodyFromRecord(
        { essay_content: { version: 1, blocks: [] }, body_plain: "Alias." },
        "essay_content",
        ["body"],
      ),
      { value: { version: 1, blocks: [] }, plain: "Alias." },
    );
  });
});

describe("utils/rich-text verse references (ESV guide row 10)", () => {
  const esvLinks = (out) => out.match(/<a href="https:\/\/www\.esv\.org\/[^"]*"/g) || [];

  test("a text node with a verse gets one link, with and without bold", async () => {
    const { renderRichText } = await import(MODULE);
    const plain = renderRichText(doc(para(text("Read John 3:16."))));
    assert.equal(esvLinks(plain).length, 1);
    const bold = renderRichText(doc(para(text("John 3:16", [{ type: "bold" }]))));
    assert.equal(esvLinks(bold).length, 1);
    assert.ok(bold.includes("<strong><a href="), bold);
  });

  test("a text node with a link mark gets no second link", async () => {
    const { renderRichText } = await import(MODULE);
    const out = renderRichText(doc(para(text("John 3:16", [{ type: "link", href: "https://example.org/" }]))));
    assert.equal((out.match(/<a /g) || []).length, 1, out);
    assert.equal(esvLinks(out).length, 0, out);
  });

  test("a reference split across two text nodes stays plain", async () => {
    const { renderRichText } = await import(MODULE);
    const out = renderRichText(doc(para(text("John 3:"), text("16"))));
    assert.equal(esvLinks(out).length, 0, out);
  });
});

describe("utils/rich-text manuscript names (Public text helpers row 6)", () => {
  const manuscripts = [
    { id: 7, common_name: "Codex Vaticanus", technical_name: "B03" },
    { id: 8, common_name: null, technical_name: "4Q11" },
  ];

  test("a published name links same-tab to its entry, beside a verse link", async () => {
    const { renderRichText } = await import(MODULE);
    const out = renderRichText(
      doc(para(text("Exodus 12:46 is in the Codex Vaticanus (c325 AD) and 4Q11."))),
      { manuscripts },
    );
    assert.ok(out.includes('<a href="/resources/manuscripts.html#manuscript-7">Codex Vaticanus</a>'), out);
    assert.ok(out.includes('<a href="/resources/manuscripts.html#manuscript-8">4Q11</a>'), out);
    assert.ok(out.includes('href="https://www.esv.org/Exodus+12:46/"'), out);
    assert.ok(!out.includes('manuscript-7" target'), out);
  });

  test("a name inside a longer word, a link mark or with no list stays plain", async () => {
    const { renderRichText } = await import(MODULE);
    const longer = renderRichText(doc(para(text("See 4Q110."))), { manuscripts });
    assert.ok(!longer.includes("manuscript-8"), longer);
    const linked = renderRichText(
      doc(para(text("Codex Vaticanus", [{ type: "link", href: "https://example.org/" }]))),
      { manuscripts },
    );
    assert.equal((linked.match(/<a /g) || []).length, 1, linked);
    const none = renderRichText(doc(para(text("Codex Vaticanus"))));
    assert.ok(!none.includes("<a "), none);
  });
});

describe("utils/rich-text footnotes", () => {
  test("a footnote renders its numbered link and not its text", async () => {
    const { renderRichText } = await import(MODULE);
    const out = renderRichText(doc(para(text("Claim"), { type: "footnote", text: "A note." })));
    assert.ok(out.includes('<a href="#fn-1" id="fnref-1">1</a>'), out);
    assert.ok(!out.includes("A note."), out);
  });
});

describe("utils/rich-text site number labels", () => {
  test("an untitled site number is its own label, and a title wins", async () => {
    const { getIdentifierLabel } = await import("../rich-text.js");
    assert.equal(getIdentifierLabel({ mega_jordan_number: "2743" }), "2743");
    assert.equal(getIdentifierLabel({ eamena_number: "EAMENA-0000001" }), "EAMENA-0000001");
    assert.equal(getIdentifierLabel({ viaf_number: "1" }), "1");
    assert.equal(getIdentifierLabel({ chinese_historical_number: "1" }), "1");
    assert.equal(getIdentifierLabel({ trismegistos_number: "1" }), "1");
    assert.equal(getIdentifierLabel({ orcid_id: "1" }), "1");
    assert.equal(getIdentifierLabel({ wikidata_id: "1" }), "1");
    assert.equal(getIdentifierLabel({ trismegistos_person_number: "1" }), "1");
    assert.equal(getIdentifierLabel({ lgpn_id: "1" }), "1");
    assert.equal(getIdentifierLabel({ pir_reference: "1" }), "1");
    assert.equal(getIdentifierLabel({ title: "Madaba", mega_jordan_number: "2743" }), "Madaba");
  });

  test("a record that holds only a Pleiades number or an ISBN shows it", async () => {
    const { getIdentifierLabel } = await import("../rich-text.js");
    assert.equal(getIdentifierLabel({ pleiades_number: "687917" }), "687917");
    assert.equal(getIdentifierLabel({ isbn: "9780000000002" }), "9780000000002");
    assert.equal(getIdentifierLabel({ isbn: "9780000000002", isbn_book_title: "A Book" }), "A Book");
  });
});

describe("utils/rich-text identifier links", () => {
  test("each kind of number builds its registry address", async () => {
    const { registryHref } = await import("../rich-text.js");
    assert.equal(registryHref("pleiades_number", "687917"), "https://pleiades.stoa.org/places/687917");
    assert.equal(registryHref("orcid_id", "0000-0002-1825-0097"), "https://orcid.org/0000-0002-1825-0097");
    assert.equal(registryHref("viaf_number", "97"), "https://viaf.org/viaf/97");
    assert.equal(registryHref("wikidata_id", "Q302"), "https://www.wikidata.org/wiki/Q302");
    assert.equal(registryHref("trismegistos_number", "12"), "https://www.trismegistos.org/text/12");
    assert.equal(registryHref("trismegistos_person_number", "12"), "https://www.trismegistos.org/person/12");
    assert.equal(registryHref("isbn", "978-0-00-000000-2"), "https://search.worldcat.org/isbn/9780000000002");
    assert.equal(registryHref("doi", "doi: 10.1000/abc(1)"), "https://doi.org/10.1000/abc(1)");
    const ntvmr = "https://ntvmr.uni-muenster.de/manuscript-workspace?docID=";
    for (const [ga, docId] of [["P52", "10052"], ["01", "20001"], ["33", "30033"], ["L5", "40005"]]) {
      assert.equal(registryHref("manuscript_ga_number", ga), ntvmr + docId);
    }
    assert.equal(registryHref("manuscript_ga_number", "P0"), "");
    assert.equal(registryHref("phi_number", "7"), "https://inscriptions.packhum.org/text/7");
    assert.equal(registryHref("edh_id", "HD000001"), "https://edh.ub.uni-heidelberg.de/edh/inschrift/HD000001");
    assert.equal(registryHref("rpc_number", "1/2"), "https://rpc.ashmus.ox.ac.uk/coins/1/2");
    assert.equal(registryHref("cil_reference", "X 1"), "");
    assert.equal(registryHref("iaa_number", "7"), "about:blank");
    assert.equal(registryHref("mega_jordan_number", "2743"), "about:blank");
    assert.equal(registryHref("chinese_historical_number", "1"), "about:blank");
  });

  test("a value of the wrong shape, or a kind with no registry, gets no link", async () => {
    const { registryHref, identifierHref } = await import("../rich-text.js");
    assert.equal(registryHref("wikidata_id", "javascript:alert(1)"), "");
    assert.equal(registryHref("doi", "Smith, J. 2001."), "");
    assert.equal(registryHref("lgpn_id", "V1-1"), "");
    assert.equal(identifierHref({ lgpn_id: "V1-1", isbn: "9780000000002" }), "");
  });

  test("a typed address wins, and a title links to the number held", async () => {
    const { identifierHref } = await import("../rich-text.js");
    assert.equal(identifierHref({ pleiades_number: "1", external_url: "https://example.org/a" }), "https://example.org/a");
    assert.equal(identifierHref({ title: "Madaba", pleiades_number: "1" }), "https://pleiades.stoa.org/places/1");
    assert.equal(identifierHref({ iaa_number: "7", pleiades_number: "1" }), "about:blank");
  });
});

test("a marked run and a marked picture carry data-ai", async () => {
  const { renderRichText } = await import(MODULE);
  const html = renderRichText(
    doc(para(text("Made.", [{ type: "ai", uses: ["generation"] }])), { type: "figure", src: "/uploads/a.jpg", alt: "A" }),
    { pictureAiUses: { "/uploads/a.jpg": "analysis" } },
  );
  assert.ok(html.includes('<span data-ai="generation">Made.</span>'), html);
  assert.ok(/<figure[^>]* data-ai="analysis"/.test(html), html);
});

describe("ID numbers in article text", () => {
  const render = async (text) => {
    const { renderRichText } = await import("../rich-text.js");
    return renderRichText({ version: 1, blocks: [{ type: "paragraph", content: [{ type: "text", text }] }] });
  };
  const hrefs = (html) => [...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1]);

  test("each named number links to its register", async () => {
    const html = await render("Rome (Wikidata Q18287233, Pleiades 423025; Library of Congress n94001605; GA P52)");
    assert.deepEqual(hrefs(html), [
      "https://www.wikidata.org/wiki/Q18287233",
      "https://pleiades.stoa.org/places/423025",
      "https://lccn.loc.gov/n94001605",
      "https://ntvmr.uni-muenster.de/manuscript-workspace?docID=10052",
    ]);
  });

  test("a bare number or a missing item stays plain", async () => {
    assert.deepEqual(hrefs(await render("Q document, 423025, P52, (no Wikidata item), GA P0")), []);
  });
});

describe("utils/rich-text plain teaser without footnotes", () => {
  test("footnotes:false leaves note text out of paragraphs, lists and tables", async () => {
    const { richTextPlainText } = await import(MODULE);
    const note = { type: "footnote", text: "A note." };
    const body = doc(
      para(text("Claim"), note),
      { type: "bulletList", items: [[text("Item"), note]] },
      { type: "table", rows: [{ cells: [{ content: [para(text("Cell"), note)] }] }] },
    );
    const withNotes = richTextPlainText(body);
    assert.ok(withNotes.includes("A note."), withNotes);
    const teaser = richTextPlainText(body, { footnotes: false });
    assert.ok(!teaser.includes("A note."), teaser);
    assert.ok(teaser.includes("Claim"), teaser);
    assert.ok(teaser.includes("Cell"), teaser);
  });
});
