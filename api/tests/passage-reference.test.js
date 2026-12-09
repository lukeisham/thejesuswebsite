// Smoke tests for api/lib/passage-reference.js: the syntax check shared by the
// ESV route and the evidence save. Uses a small fake response, not Express.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const ERRORS = require("../lib/error-codes");
const {
  normalizePassageReference,
  isPassageReference,
  validatePassageFields,
} = require("../lib/passage-reference");

function fakeResponse() {
  return {
    statusCode: null,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
}

describe("isPassageReference", () => {
  test("accepts a chapter and verse range and a book with a verse", () => {
    assert.equal(isPassageReference("Luke 1:1-3"), true);
    assert.equal(isPassageReference("John 3:16"), true);
  });

  test("refuses a character outside the allowlist, a reference over 60 characters, and a non-string", () => {
    assert.equal(isPassageReference("Luke!1@1"), false);
    assert.equal(isPassageReference("a".repeat(61)), false);
    assert.equal(isPassageReference(316), false);
  });
});

describe("normalizePassageReference", () => {
  test("trims and collapses whitespace, and maps null and undefined to empty", () => {
    assert.equal(normalizePassageReference("  Luke   1:1 "), "Luke 1:1");
    assert.equal(normalizePassageReference(null), "");
    assert.equal(normalizePassageReference(undefined), "");
  });
});

describe("validatePassageFields", () => {
  const FIELDS = ["primary_verse", "secondary_verse"];

  test("sends a 400 that names the field and returns false for a bad value", () => {
    const res = fakeResponse();
    const ok = validatePassageFields({ primary_verse: "Luke!1@1" }, res, FIELDS);
    assert.equal(ok, false);
    assert.equal(res.statusCode, 400);
    assert.equal(res.body.error.code, ERRORS.INVALID_VERSE_REFERENCE.code);
    assert.equal(res.body.error.code, "E-INPUT-040");
    assert.equal(res.body.error.context.field, "primary_verse");
  });

  test("names the secondary field when only that one is bad", () => {
    const res = fakeResponse();
    const ok = validatePassageFields({ primary_verse: "John 3:16", secondary_verse: 12 }, res, FIELDS);
    assert.equal(ok, false);
    assert.equal(res.statusCode, 400);
    assert.equal(res.body.error.context.field, "secondary_verse");
  });

  test("returns true and sends nothing when the fields are absent, null or blank", () => {
    const res = fakeResponse();
    assert.equal(validatePassageFields({}, res, FIELDS), true);
    assert.equal(validatePassageFields({ primary_verse: null, secondary_verse: "   " }, res, FIELDS), true);
    assert.equal(res.statusCode, null);
  });
});
