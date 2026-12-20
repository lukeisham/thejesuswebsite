// Smoke tests for lib/journal-field-validation.js — node:test + node:assert.
// Checks that valid bodies pass and each bad value returns the right registry
// error and field name.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const {
  validateJournalFields,
  ABSTRACT_MAX_LENGTH,
  FOOTNOTE_MAX_LENGTH,
  FOOTNOTE_MAX_COUNT,
} = require("../lib/journal-field-validation");
const ERRORS = require("../lib/error-codes");

const RESPONSE = { allowStrength: true };
const ESSAY = { allowStrength: false };

describe("validateJournalFields: valid bodies", () => {
  test("an empty body passes", () => {
    assert.equal(validateJournalFields({}, ESSAY), null);
    assert.equal(validateJournalFields(undefined, ESSAY), null);
  });

  test("a full valid response body passes", () => {
    const body = {
      abstract: "A short abstract.",
      strength: 3,
      footnotes: [{ content: "One." }, { content: "Two." }],
    };
    assert.equal(validateJournalFields(body, RESPONSE), null);
  });

  test("null abstract and null strength pass (they clear the field)", () => {
    assert.equal(
      validateJournalFields({ abstract: null, strength: null }, RESPONSE),
      null,
    );
  });

  test("limits are accepted at exactly the maximum", () => {
    const body = {
      abstract: "a".repeat(ABSTRACT_MAX_LENGTH),
      footnotes: Array.from({ length: FOOTNOTE_MAX_COUNT }, () => ({
        content: "n".repeat(FOOTNOTE_MAX_LENGTH),
      })),
    };
    assert.equal(validateJournalFields(body, ESSAY), null);
  });
});

describe("validateJournalFields: abstract", () => {
  test("an abstract over the limit returns INPUT_EXCEEDS_MAX_LENGTH", () => {
    const problem = validateJournalFields(
      { abstract: "a".repeat(ABSTRACT_MAX_LENGTH + 1) },
      ESSAY,
    );
    assert.equal(problem.field, "abstract");
    assert.equal(problem.errorDef, ERRORS.INPUT_EXCEEDS_MAX_LENGTH);
  });

  test("a non-string abstract returns INVALID_BODY_FIELD", () => {
    const problem = validateJournalFields({ abstract: 12 }, ESSAY);
    assert.equal(problem.field, "abstract");
    assert.equal(problem.errorDef, ERRORS.INVALID_BODY_FIELD);
  });
});

describe("validateJournalFields: strength", () => {
  for (const bad of [0, 6, 2.5, "3", true]) {
    test(`strength ${JSON.stringify(bad)} returns INVALID_NUMERIC_PARAM`, () => {
      const problem = validateJournalFields({ strength: bad }, RESPONSE);
      assert.equal(problem.field, "strength");
      assert.equal(problem.errorDef, ERRORS.INVALID_NUMERIC_PARAM);
    });
  }

  test("1 and 5 pass", () => {
    assert.equal(validateJournalFields({ strength: 1 }, RESPONSE), null);
    assert.equal(validateJournalFields({ strength: 5 }, RESPONSE), null);
  });

  test("a strength key on an essay or historiography is rejected", () => {
    const problem = validateJournalFields({ strength: 3 }, ESSAY);
    assert.equal(problem.field, "strength");
    assert.equal(problem.errorDef, ERRORS.INVALID_BODY_FIELD);
  });
});

describe("validateJournalFields: footnotes", () => {
  test("footnotes that are not an array are rejected", () => {
    const problem = validateJournalFields({ footnotes: "text" }, ESSAY);
    assert.equal(problem.field, "footnotes");
    assert.equal(problem.errorDef, ERRORS.INVALID_BODY_FIELD);
  });

  test("more than the maximum count is rejected", () => {
    const footnotes = Array.from({ length: FOOTNOTE_MAX_COUNT + 1 }, () => ({
      content: "x",
    }));
    const problem = validateJournalFields({ footnotes }, ESSAY);
    assert.equal(problem.field, "footnotes");
    assert.equal(problem.errorDef, ERRORS.INVALID_BODY_FIELD);
  });

  test("a blank footnote names its position in the field", () => {
    const problem = validateJournalFields(
      { footnotes: [{ content: "ok" }, { content: "   " }] },
      ESSAY,
    );
    assert.equal(problem.field, "footnotes[1].content");
    assert.equal(problem.errorDef, ERRORS.INVALID_BODY_FIELD);
  });

  test("a footnote that is a bare string is rejected", () => {
    const problem = validateJournalFields({ footnotes: ["text"] }, ESSAY);
    assert.equal(problem.field, "footnotes[0].content");
  });

  test("a footnote over the length limit returns INPUT_EXCEEDS_MAX_LENGTH", () => {
    const problem = validateJournalFields(
      { footnotes: [{ content: "n".repeat(FOOTNOTE_MAX_LENGTH + 1) }] },
      ESSAY,
    );
    assert.equal(problem.field, "footnotes[0].content");
    assert.equal(problem.errorDef, ERRORS.INPUT_EXCEEDS_MAX_LENGTH);
  });
});

describe("validateJournalFields: slug and typed columns", () => {
  const { ESSAY_COLUMNS, RESPONSE_COLUMNS, HISTORIOGRAPHY_COLUMNS } = require("../lib/journal-field-validation");

  test("a valid slug and null optional columns pass", () => {
    const body = { slug: "a-slug-2", essay_title: null, doi: null, two_column: 0 };
    assert.equal(validateJournalFields(body, { ...ESSAY, columns: ESSAY_COLUMNS }), null);
  });

  test("a bad slug returns INVALID_SLUG", () => {
    const problem = validateJournalFields({ slug: "Bad_Slug" }, ESSAY);
    assert.equal(problem.field, "slug");
    assert.equal(problem.errorDef, ERRORS.INVALID_SLUG);
  });

  test("a wrong type returns INVALID_BODY_FIELD naming the column", () => {
    const problem = validateJournalFields(
      { essay_title: 5 },
      { ...ESSAY, columns: ESSAY_COLUMNS },
    );
    assert.equal(problem.field, "essay_title");
    assert.equal(problem.errorDef, ERRORS.INVALID_BODY_FIELD);
  });

  test("published_draft takes only 0 or 1", () => {
    const options = { ...ESSAY, columns: ESSAY_COLUMNS };
    assert.equal(validateJournalFields({ published_draft: 1 }, options), null);
    assert.equal(validateJournalFields({ published_draft: true }, options).field, "published_draft");
    assert.equal(validateJournalFields({ published_draft: null }, options).field, "published_draft");
  });

  test("challenge_id takes an integer or null", () => {
    const options = { ...RESPONSE, columns: RESPONSE_COLUMNS };
    assert.equal(validateJournalFields({ challenge_id: null }, options), null);
    assert.equal(validateJournalFields({ challenge_id: "4" }, options).errorDef, ERRORS.INVALID_NUMERIC_PARAM);
  });

  test("historiography_period takes a listed value or null", () => {
    const options = { ...ESSAY, columns: HISTORIOGRAPHY_COLUMNS };
    assert.equal(validateJournalFields({ historiography_period: "medieval" }, options), null);
    assert.equal(validateJournalFields({ historiography_period: null, period_sort_order: null }, options), null);
    assert.equal(validateJournalFields({ historiography_period: "other" }, options).field, "historiography_period");
  });
});

describe("validateJournalFields: storedSlug", () => {
  test("a slug equal to storedSlug passes even when it breaks the pattern", () => {
    assert.equal(validateJournalFields({ slug: "Old_Slug" }, { ...ESSAY, storedSlug: "Old_Slug" }), null);
  });

  test("a different bad slug still fails", () => {
    const problem = validateJournalFields({ slug: "New_Bad" }, { ...ESSAY, storedSlug: "Old_Slug" });
    assert.equal(problem.errorDef, ERRORS.INVALID_SLUG);
  });
});

describe("validateJournalFields: rich-text document bodies", () => {
  const { ESSAY_COLUMNS, RESPONSE_COLUMNS } = require("../lib/journal-field-validation");
  const essayOptions = { ...ESSAY, columns: ESSAY_COLUMNS };
  const document = {
    version: 1,
    blocks: [{ type: "paragraph", content: [{ type: "text", text: "Words." }] }],
  };

  test("a document body with its marker passes", () => {
    assert.equal(
      validateJournalFields(
        { essay_content: document, essay_content_format: "document" },
        essayOptions,
      ),
      null,
    );
    assert.equal(
      validateJournalFields(
        { essay_content: JSON.stringify(document), essay_content_format: "document" },
        essayOptions,
      ),
      null,
    );
  });

  test("a markdown string in a document field is rejected naming the field", () => {
    const problem = validateJournalFields(
      { essay_content: "**markdown**", essay_content_format: "document" },
      essayOptions,
    );
    assert.equal(problem.field, "essay_content");
    assert.equal(problem.errorDef, ERRORS.INVALID_RICH_TEXT_DOCUMENT);
  });

  test("a document in a markdown field is rejected", () => {
    const problem = validateJournalFields(
      { essay_content: document, essay_content_format: "markdown" },
      essayOptions,
    );
    assert.equal(problem.errorDef, ERRORS.INVALID_RICH_TEXT_DOCUMENT);
  });

  test("an unknown block is rejected naming the path", () => {
    const problem = validateJournalFields(
      {
        essay_content: { version: 1, blocks: [{ type: "codeBlock", content: [] }] },
        essay_content_format: "document",
      },
      essayOptions,
    );
    assert.equal(problem.field, "essay_content.blocks[0].type");
  });

  test("an unsupported version gets its own error code", () => {
    const problem = validateJournalFields(
      { response_content: { version: 2, blocks: [] }, response_content_format: "document" },
      { ...RESPONSE, columns: RESPONSE_COLUMNS },
    );
    assert.equal(problem.errorDef, ERRORS.UNSUPPORTED_RICH_TEXT_VERSION);
  });

  test("a bad format marker and a plain markdown body", () => {
    assert.equal(
      validateJournalFields({ essay_content_format: "html" }, essayOptions).field,
      "essay_content_format",
    );
    assert.equal(
      validateJournalFields(
        { essay_content: "**markdown**", essay_content_format: "markdown" },
        essayOptions,
      ),
      null,
    );
  });

  test("abstract and footnote limits still hold beside a document body", () => {
    const problem = validateJournalFields(
      {
        essay_content: document,
        essay_content_format: "document",
        abstract: "a".repeat(ABSTRACT_MAX_LENGTH + 1),
      },
      essayOptions,
    );
    assert.equal(problem.field, "abstract");
  });
});
