// Smoke tests for utils/verse-links.js — node:test + node:assert.
// Loads the real ES module with dynamic import() (TEST-9). The address
// tests moved here from frontend/tests/resources.test.js with the function.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");

const MODULE = "../verse-links.js";

// Reads the href of every link in a result, in order.
const hrefs = (html) => [...html.matchAll(/<a href="([^"]*)"/g)].map((m) => m[1]);

describe("utils/verse-links esvPassageUrl", () => {
  test("a passage links to its esv.org page", async () => {
    const { esvPassageUrl } = await import(MODULE);
    assert.equal(esvPassageUrl("Psalm 40:6-8"), "https://www.esv.org/Psalm+40:6-8/");
  });

  test("stray spaces in a stored reference do not reach the address", async () => {
    const { esvPassageUrl } = await import(MODULE);
    assert.equal(esvPassageUrl(" 1  Samuel 2:1 "), "https://www.esv.org/1+Samuel+2:1/");
  });
});

describe("utils/verse-links linkVerseReferences: reference forms", () => {
  test("a single verse, a numbered book and an abbreviation each link once", async () => {
    const { linkVerseReferences } = await import(MODULE);
    assert.deepEqual(hrefs(linkVerseReferences("See John 3:16.")), [
      "https://www.esv.org/John+3:16/",
    ]);
    assert.deepEqual(hrefs(linkVerseReferences("1 John 3:16")), [
      "https://www.esv.org/1+John+3:16/",
    ]);
    assert.deepEqual(hrefs(linkVerseReferences("Gen. 1:1")), [
      "https://www.esv.org/Gen+1:1/",
    ]);
  });

  test("the link text is the reference as typed", async () => {
    const { linkVerseReferences } = await import(MODULE);
    assert.equal(
      linkVerseReferences("Gen. 1:1"),
      '<a href="https://www.esv.org/Gen+1:1/" target="_blank" rel="noopener noreferrer">Gen. 1:1</a>',
    );
  });

  test("a range with a hyphen or an en dash makes one link", async () => {
    const { linkVerseReferences } = await import(MODULE);
    assert.equal(hrefs(linkVerseReferences("Luke 1:1-3")).length, 1);
    const enDash = linkVerseReferences("Luke 1:1\u20133");
    assert.equal(hrefs(enDash).length, 1);
    assert.equal(hrefs(enDash)[0], "https://www.esv.org/Luke+1:1-3/");
  });

  test("a range across chapters makes one link across chapters", async () => {
    const { linkVerseReferences } = await import(MODULE);
    const out = linkVerseReferences("Genesis 1:1\u20132:3");
    assert.equal(hrefs(out).length, 1);
    assert.equal(hrefs(out)[0], "https://www.esv.org/Genesis+1:1-2:3/");
  });

  test("a second verse after a comma or semicolon stays plain", async () => {
    const { linkVerseReferences } = await import(MODULE);
    const comma = linkVerseReferences("John 3:16, 18");
    assert.equal(hrefs(comma).length, 1);
    assert.ok(comma.endsWith(", 18"));
    const semi = linkVerseReferences("John 3:16; 4:1");
    assert.equal(hrefs(semi).length, 1);
    assert.ok(semi.endsWith("; 4:1"));
  });

  test("a chapter with no verse, a one-chapter book and a non-book word stay plain", async () => {
    const { linkVerseReferences } = await import(MODULE);
    for (const text of ["Psalm 23", "Jude 6", "Table 2", "Table 2:3"]) {
      assert.equal(linkVerseReferences(text), text, text);
    }
  });

  test("lower-case words that look like a book stay plain", async () => {
    const { linkVerseReferences } = await import(MODULE);
    assert.equal(linkVerseReferences("is 3:1"), "is 3:1");
    assert.equal(linkVerseReferences("am 3:16"), "am 3:16");
  });

  test("a longer name is not cut short to a shorter book", async () => {
    const { linkVerseReferences } = await import(MODULE);
    assert.deepEqual(hrefs(linkVerseReferences("Johnson 3:1")), []);
    assert.deepEqual(hrefs(linkVerseReferences("Song of Songs 2:1")), [
      "https://www.esv.org/Song+of+Songs+2:1/",
    ]);
  });
});

describe("utils/verse-links linkVerseReferences: skipped text", () => {
  test("no link is added inside an existing link, code, pre or figcaption", async () => {
    const { linkVerseReferences } = await import(MODULE);
    const cases = [
      '<a href="#x">John 3:16</a>',
      "<code>John 3:16</code>",
      "<pre>John 3:16</pre>",
      "<figure><img src=\"a.jpg\" alt=\"John 3:16\"><figcaption>John 3:16</figcaption></figure>",
    ];
    for (const html of cases) {
      assert.equal(linkVerseReferences(html), html, html);
    }
  });

  test("no link is added inside an inline identifier badge", async () => {
    const { linkVerseReferences } = await import(MODULE);
    const html = '<span class="inline-identifier">John 3:16</span>';
    assert.equal(linkVerseReferences(html), html);
  });

  test("text after a skipped element is still linked", async () => {
    const { linkVerseReferences } = await import(MODULE);
    const out = linkVerseReferences("<a href=\"#x\">note</a> then John 3:16");
    assert.deepEqual(
      hrefs(out).filter((href) => href.includes("esv.org")),
      ["https://www.esv.org/John+3:16/"],
    );
  });

  test("a tag's attribute text is never linked", async () => {
    const { linkVerseReferences } = await import(MODULE);
    const html = '<img src="x" alt="John 3:16">';
    assert.equal(linkVerseReferences(html), html);
  });
});

describe("utils/verse-links linkVerseReferences: escaped input", () => {
  test("an escaped ampersand in the text is not escaped a second time", async () => {
    const { linkVerseReferences } = await import(MODULE);
    const out = linkVerseReferences("Tom &amp; John 3:16");
    assert.ok(out.startsWith("Tom &amp; "));
    assert.ok(!out.includes("&amp;amp;"));
  });

  test("hostile text stays escaped and the address holds no markup", async () => {
    const { linkVerseReferences } = await import(MODULE);
    const out = linkVerseReferences("&lt;script&gt; John 3:16 &quot;x&quot;");
    assert.ok(!out.includes("<script>"));
    assert.ok(out.includes("&lt;script&gt;"));
    assert.equal(hrefs(out).length, 1);
    assert.ok(!hrefs(out)[0].includes('"'));
  });

  test("a non-string input returns an empty string and does not throw", async () => {
    const { linkVerseReferences } = await import(MODULE);
    assert.equal(linkVerseReferences(null), "");
    assert.equal(linkVerseReferences(undefined), "");
  });
});
