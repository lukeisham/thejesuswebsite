// Tests for lib/rich-text-document.js — the stored document contract:
// every block, inline node and mark validates, every rejection names the
// field and path, and the plain shadow carries the words search reads.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const {
  validateDocument,
  parseDocument,
  serialiseDocument,
  plainText,
  findBrokenAtomics,
  validateBodyField,
  applyRichTextFields,
  emptyDocument,
  isSafeLinkHref,
} = require("../lib/rich-text-document");
const ERRORS = require("../lib/error-codes");

const FULL = {
  version: 1,
  blocks: [
    { type: "heading", level: 1, content: [{ type: "text", text: "Title" }] },
    { type: "heading", level: 2, content: [{ type: "text", text: "Section" }] },
    {
      type: "paragraph",
      content: [
        { type: "text", text: "Bold ", marks: [{ type: "bold" }] },
        {
          type: "text",
          text: "italic highlight link",
          marks: [
            { type: "italic" },
            { type: "highlight" },
            { type: "link", href: "https://example.org/x" },
          ],
        },
        { type: "mla", sourceId: 42 },
        { type: "footnote", text: "A note." },
        { type: "identifier", identifierId: 7 },
        { type: "hardBreak" },
        { type: "text", text: "after break" },
      ],
    },
    { type: "bulletList", items: [[{ type: "text", text: "one" }], [{ type: "text", text: "two" }]] },
    { type: "orderedList", start: 3, items: [[{ type: "text", text: "three" }]] },
    {
      type: "blockquote",
      content: [{ type: "paragraph", content: [{ type: "text", text: "quoted" }] }],
    },
    {
      type: "table",
      rows: [
        {
          cells: [
            {
              header: true, align: "left", colspan: 2, rowspan: 1, colwidth: [120, 80],
              content: [{ type: "paragraph", content: [{ type: "text", text: "Wide header" }] }],
            },
            {
              header: true, align: "right", colspan: 1, rowspan: 2, colwidth: [60],
              content: [{ type: "paragraph", content: [{ type: "text", text: "Tall" }] }],
            },
          ],
        },
        {
          cells: [
            {
              header: false, align: "center", colspan: 1, rowspan: 1, colwidth: [120],
              content: [{ type: "paragraph", content: [{ type: "text", text: "a" }] }],
            },
            {
              header: false, align: null, colspan: 1, rowspan: 1, colwidth: [80],
              content: [{ type: "paragraph", content: [{ type: "text", text: "b" }] }],
            },
          ],
        },
      ],
    },
    {
      type: "figure", pictureId: 9, src: "/uploads/x.jpg", caption: "Cap",
      alt: "Alt", credit: "Cr", align: "left", size: "800x600",
    },
    { type: "pullQuote", content: [{ type: "text", text: "Pull this." }] },
    { type: "video", videoId: "abc_DEF-123", title: "Talk" },
  ],
};

describe("validateDocument: valid documents", () => {
  test("a document holding every block, node and mark validates unchanged", () => {
    const result = validateDocument(FULL, "essay_content");
    assert.equal(result.ok, true);
    assert.deepStrictEqual(result.document, FULL);
  });

  test("the stored JSON text validates and serialises back identically", () => {
    const stored = serialiseDocument(FULL, "essay_content");
    assert.deepStrictEqual(parseDocument(stored, "essay_content"), FULL);
    assert.equal(serialiseDocument(stored, "essay_content"), stored);
  });

  test("an empty body is one empty paragraph", () => {
    assert.deepStrictEqual(validateDocument({ version: 1, blocks: [] }).document, emptyDocument());
    assert.equal(plainText(emptyDocument()), "");
  });

  test("defaults fill: figure nulls, cell shape, ordered start 1 dropped", () => {
    const result = validateDocument({
      version: 1,
      blocks: [
        { type: "figure", src: "/a.webp" },
        { type: "orderedList", start: 1, items: [[{ type: "text", text: "x" }]] },
        {
          type: "table",
          rows: [{ cells: [{ content: [{ type: "paragraph", content: [] }] }] }],
        },
      ],
    });
    assert.equal(result.ok, true);
    assert.deepStrictEqual(result.document.blocks[0], {
      type: "figure", pictureId: null, src: "/a.webp", caption: null,
      alt: null, credit: null, align: null, size: null,
    });
    assert.equal("start" in result.document.blocks[1], false);
    assert.deepStrictEqual(result.document.blocks[2].rows[0].cells[0], {
      header: false, align: null, colspan: 1, rowspan: 1, colwidth: null,
      content: [{ type: "paragraph", content: [] }],
    });
  });

  test("an explicitly blank figure alt stays blank, distinct from absent", () => {
    const result = validateDocument({
      version: 1,
      blocks: [{ type: "figure", src: "/a.webp", caption: "Cap", alt: "" }],
    });
    assert.equal(result.document.blocks[0].alt, "");
    assert.equal(result.document.blocks[0].credit, null);
  });
});

describe("validateDocument: rejections name field and path", () => {
  const cases = [
    [{ version: 2, blocks: [] }, "version", ERRORS.UNSUPPORTED_RICH_TEXT_VERSION],
    [{ version: "1", blocks: [] }, "version", ERRORS.INVALID_RICH_TEXT_DOCUMENT],
    [{ version: 1, blocks: [], extra: true }, "extra", ERRORS.INVALID_RICH_TEXT_DOCUMENT],
    [
      { version: 1, blocks: [{ type: "codeBlock", content: [] }] },
      "blocks[0].type",
      ERRORS.INVALID_RICH_TEXT_DOCUMENT,
    ],
    [
      { version: 1, blocks: [{ type: "paragraph", content: [], align: "center" }] },
      "blocks[0].align",
      ERRORS.INVALID_RICH_TEXT_DOCUMENT,
    ],
    [
      { version: 1, blocks: [{ type: "heading", level: 3, content: [] }] },
      "blocks[0].level",
      ERRORS.INVALID_RICH_TEXT_DOCUMENT,
    ],
    [
      {
        version: 1,
        blocks: [{
          type: "paragraph",
          content: [{ type: "text", text: "x", marks: [{ type: "underline" }] }],
        }],
      },
      "blocks[0].content[0].marks[0].type",
      ERRORS.INVALID_RICH_TEXT_DOCUMENT,
    ],
    [
      {
        version: 1,
        blocks: [{
          type: "paragraph",
          content: [{ type: "text", text: "x", marks: [{ type: "bold" }, { type: "bold" }] }],
        }],
      },
      "blocks[0].content[0].marks[1]",
      ERRORS.INVALID_RICH_TEXT_DOCUMENT,
    ],
    [
      { version: 1, blocks: [{ type: "paragraph", content: [{ type: "mla", sourceId: 0 }] }] },
      "blocks[0].content[0].sourceId",
      ERRORS.INVALID_RICH_TEXT_DOCUMENT,
    ],
    [
      { version: 1, blocks: [{ type: "paragraph", content: [{ type: "footnote", text: " " }] }] },
      "blocks[0].content[0].text",
      ERRORS.INVALID_RICH_TEXT_DOCUMENT,
    ],
    [
      { version: 1, blocks: [{ type: "figure", src: "https://example.org/x.jpg" }] },
      "blocks[0].src",
      ERRORS.INVALID_RICH_TEXT_DOCUMENT,
    ],
    [
      { version: 1, blocks: [{ type: "figure", src: "/x.svg" }] },
      "blocks[0].src",
      ERRORS.INVALID_RICH_TEXT_DOCUMENT,
    ],
    [
      { version: 1, blocks: [{ type: "figure", src: "/x.jpg", align: "center" }] },
      "blocks[0].align",
      ERRORS.INVALID_RICH_TEXT_DOCUMENT,
    ],
    [
      { version: 1, blocks: [{ type: "video", videoId: "../evil", title: "x" }] },
      "blocks[0].videoId",
      ERRORS.INVALID_RICH_TEXT_DOCUMENT,
    ],
    [
      {
        version: 1,
        blocks: [{
          type: "table",
          rows: [{ cells: [{ colspan: 2, colwidth: [10], content: [{ type: "paragraph", content: [] }] }] }],
        }],
      },
      "blocks[0].rows[0].cells[0].colwidth",
      ERRORS.INVALID_RICH_TEXT_DOCUMENT,
    ],
  ];
  for (const [document, path, errorDef] of cases) {
    test(`rejects at ${path}`, () => {
      const result = validateDocument(document, "essay_content");
      assert.equal(result.ok, false);
      assert.equal(result.field, "essay_content");
      assert.equal(result.path, path);
      assert.equal(result.errorDef, errorDef);
      assert.equal(result.code, errorDef.code);
    });
  }

  test("a table inside a table is refused", () => {
    const inner = { type: "table", rows: [{ cells: [{ content: [{ type: "paragraph", content: [] }] }] }] };
    const result = validateDocument({
      version: 1,
      blocks: [{ type: "table", rows: [{ cells: [{ content: [inner] }] }] }],
    });
    assert.equal(result.ok, false);
    assert.match(result.reason, /cannot hold a table/);
  });

  test("nesting past the limit is refused", () => {
    let block = { type: "paragraph", content: [] };
    for (let i = 0; i < 6; i++) block = { type: "blockquote", content: [block] };
    const result = validateDocument({ version: 1, blocks: [block] });
    assert.equal(result.ok, false);
    assert.match(result.reason, /nest deeper/);
  });

  test("more footnotes than the limit is refused", () => {
    const content = Array.from({ length: 101 }, () => ({ type: "footnote", text: "n" }));
    const result = validateDocument({ version: 1, blocks: [{ type: "paragraph", content }] });
    assert.equal(result.ok, false);
    assert.match(result.reason, /footnotes/);
  });

  test("non-JSON stored text is refused, and parseDocument throws coded", () => {
    assert.equal(validateDocument("**markdown**", "blog_content").ok, false);
    assert.throws(
      () => parseDocument({ version: 9, blocks: [] }, "blog_content"),
      (error) => error.code === "E-INPUT-052" && error.field === "blog_content",
    );
  });
});

describe("link rule", () => {
  for (const good of ["https://example.org/x", "http://example.org", "/evidence/x", "#fn-1", "?page=2", "../up", "./here", "relative/path"]) {
    test(`accepts ${good}`, () => assert.equal(isSafeLinkHref(good), true));
  }
  for (const bad of ["javascript:alert(1)", "data:text/html,x", "vbscript:x", "example.com/x", "", " https://example.org ", "https://exa mple.org", 42, null]) {
    test(`refuses ${JSON.stringify(bad)}`, () => assert.equal(isSafeLinkHref(bad), false));
  }

  test("a bad link mark is refused naming its href path", () => {
    const result = validateDocument({
      version: 1,
      blocks: [{
        type: "paragraph",
        content: [{ type: "text", text: "x", marks: [{ type: "link", href: "javascript:alert(1)" }] }],
      }],
    }, "blog_content");
    assert.equal(result.ok, false);
    assert.equal(result.path, "blocks[0].content[0].marks[0].href");
  });
});

describe("plainText", () => {
  test("every block kind contributes its words", () => {
    assert.equal(
      plainText(FULL),
      [
        "Title",
        "Section",
        "Bold italic highlight link [A note.]\nafter break",
        "one\ntwo",
        "three",
        "quoted",
        "Wide header Tall\na b",
        "Cap\nAlt\nCr",
        "Pull this.",
        "Talk",
      ].join("\n\n"),
    );
  });

  test("a figure whose alt repeats its caption says it once", () => {
    const document = {
      version: 1,
      blocks: [{ type: "figure", src: "/a.webp", caption: "Cap", alt: "Cap", credit: null }],
    };
    assert.equal(plainText(document), "Cap");
  });

  test("a figure caption title loses its italic asterisks", () => {
    const document = {
      version: 1,
      blocks: [
        { type: "figure", src: "/a.webp", caption: "Maker, *Title*, 1900", alt: "Maker, Title, 1900" },
      ],
    };
    assert.equal(plainText(document), "Maker, Title, 1900");
  });
});

describe("findBrokenAtomics", () => {
  test("unlinked MLA and identifier nodes are named by path", () => {
    const broken = findBrokenAtomics(
      FULL,
      { mlaIds: new Set(), identifierIds: new Set([7]) },
      "essay_content",
    );
    assert.deepStrictEqual(broken, [
      { field: "essay_content", path: "blocks[2].content[2]", type: "mla", id: 42 },
    ]);
  });
});

describe("validateBodyField and applyRichTextFields", () => {
  test("a non-document string is refused naming the field", () => {
    const problem = validateBodyField({ blog_content: "**md**" }, "blog_content");
    assert.equal(problem.field, "blog_content");
    assert.equal(problem.errorDef, ERRORS.INVALID_RICH_TEXT_DOCUMENT);
  });

  test("a format key is refused naming that key, with or without a body", () => {
    assert.equal(
      validateBodyField(
        { blog_content: emptyDocument(), blog_content_format: "document" },
        "blog_content",
      ).field,
      "blog_content_format",
    );
    assert.equal(
      validateBodyField({ blog_content_format: "bogus" }, "blog_content").field,
      "blog_content_format",
    );
  });

  test("absent, null and empty fields pass; a document and its JSON text pass", () => {
    assert.equal(validateBodyField({}, "blog_content"), null);
    assert.equal(validateBodyField({ blog_content: null }, "blog_content"), null);
    assert.equal(validateBodyField({ blog_content: "" }, "blog_content"), null);
    assert.equal(validateBodyField({ essay_content: FULL }, "essay_content"), null);
    assert.equal(
      validateBodyField({ essay_content: JSON.stringify(FULL) }, "essay_content"),
      null,
    );
  });

  test("a document save stores JSON and the derived shadow, ignoring client plain", () => {
    const row = {};
    applyRichTextFields(
      row,
      { essay_content: FULL, essay_content_plain: "client supplied" },
      ["essay_content"],
    );
    assert.equal("essay_content_format" in row, false);
    assert.deepStrictEqual(JSON.parse(row.essay_content), FULL);
    assert.equal(row.essay_content_plain, plainText(FULL));
  });

  test("a document sent as JSON text stores the normalised document", () => {
    const row = {};
    applyRichTextFields(
      row,
      { essay_content: JSON.stringify(FULL) },
      ["essay_content"],
    );
    assert.deepStrictEqual(JSON.parse(row.essay_content), FULL);
    assert.equal(row.essay_content_plain, plainText(FULL));
  });

  test("a non-document string save is refused naming the field", () => {
    assert.throws(
      () =>
        applyRichTextFields({}, { essay_content: "## Head\n\n**Bold**." }, [
          "essay_content",
        ]),
      (error) => error.code === "E-INPUT-051" && error.field === "essay_content",
    );
  });

  test("an untouched field keeps its stored body and shadow", () => {
    const row = { essay_title: "New" };
    applyRichTextFields(row, { essay_title: "New" }, ["essay_content"], {
      essay_content_plain: "old",
    });
    assert.deepStrictEqual(row, { essay_title: "New" });
  });

  test("a format key without a body is refused naming that key", () => {
    assert.throws(
      () =>
        applyRichTextFields({}, { essay_content_format: "document" }, ["essay_content"], {
          essay_content_plain: "old",
        }),
      (error) =>
        error.code === "E-INPUT-051" && error.field === "essay_content_format",
    );
  });

  test("clearing a document body stores the empty document", () => {
    const row = {};
    applyRichTextFields(row, { essay_content: null }, ["essay_content"], {
      essay_content_plain: "old",
    });
    assert.deepStrictEqual(JSON.parse(row.essay_content), emptyDocument());
    assert.equal(row.essay_content_plain, "");
  });
});

describe("footnote nodes by body field", () => {
  const NOTE = { type: "footnote", text: "A note." };
  const paragraphWith = (...content) => ({ type: "paragraph", content: [{ type: "text", text: "Body " }, ...content] });

  test("a footnote in a blog, challenge or evidence body is accepted", () => {
    const body = { version: 1, blocks: [paragraphWith(NOTE)] };
    for (const field of ["blog_content", "challenge_body", "description"]) {
      assert.equal(validateDocument(body, field).ok, true, field);
    }
  });

  test("a footnote nested in a blockquote, list or table cell is refused in a challenge summary", () => {
    const nested = [
      { type: "blockquote", content: [paragraphWith(NOTE)] },
      { type: "bulletList", items: [[NOTE]] },
      {
        type: "table",
        rows: [{ cells: [{ content: [paragraphWith(NOTE)] }] }],
      },
    ];
    for (const block of nested) {
      const result = validateDocument({ version: 1, blocks: [block] }, "challenge_summary");
      assert.equal(result.ok, false, JSON.stringify(block));
      assert.equal(result.field, "challenge_summary");
      assert.match(result.reason, /footnote is not allowed in challenge_summary/);
    }
  });

  test("a footnote in an essay body, including nested, is still accepted", () => {
    const body = {
      version: 1,
      blocks: [{ type: "blockquote", content: [paragraphWith(NOTE)] }],
    };
    const row = {};
    applyRichTextFields(row, { essay_content: body }, ["essay_content"]);
    assert.deepStrictEqual(JSON.parse(row.essay_content), body);
    assert.equal(row.essay_content_plain, plainText(body));
  });
});

describe("AI marks", () => {
  const stored = (marks, aiUses) => ({
    version: 1,
    blocks: [
      { type: "paragraph", content: [{ type: "text", text: "made", marks }] },
      { type: "video", videoId: "abcdefghijk", title: null, aiUses },
    ],
  });

  test("an ai mark and a block's aiUses validate, and an unknown use is refused", () => {
    assert.equal(validateDocument(stored([{ type: "ai", uses: ["generation"] }], ["analysis"])).ok, true);
    assert.equal(validateDocument(stored([{ type: "ai", uses: ["invented"] }], ["analysis"])).ok, false);
    assert.equal(validateDocument(stored([], ["invented"])).ok, false);
  });
});

describe("footnote noteId", () => {
  const paragraphWith = (node) => ({ version: 1, blocks: [{ type: "paragraph", content: [node] }] });

  test("a footnote with a positive integer noteId validates and keeps the noteId", () => {
    const result = validateDocument(paragraphWith({ type: "footnote", text: "Shared.", noteId: 3 }), "essay_content");
    assert.equal(result.ok, true);
    assert.deepEqual(result.document.blocks[0].content[0], { type: "footnote", text: "Shared.", noteId: 3 });
  });

  test("a footnote without noteId validates and gains no noteId key", () => {
    const result = validateDocument(paragraphWith({ type: "footnote", text: "Own." }), "essay_content");
    assert.equal(result.ok, true);
    assert.equal("noteId" in result.document.blocks[0].content[0], false);
  });

  test("a noteId that is not a positive integer is refused, naming noteId", () => {
    for (const noteId of [0, -2, 1.5, "3", null]) {
      const result = validateDocument(paragraphWith({ type: "footnote", text: "Bad.", noteId }), "essay_content");
      assert.equal(result.ok, false, `noteId ${JSON.stringify(noteId)} must be refused`);
      assert.match(result.path, /\.noteId$/);
    }
  });
});
