const { test } = require("node:test");
const assert = require("node:assert/strict");
const { recordPayload, identifierChange } = require("../assets/js/admin-record-form.js");
const { RECORD_KINDS } = require("../assets/js/admin-record-kinds.js");

const values = { title: " Invented ", slug: "invented", witness_type: "external", date_from: "96", date_to: "", author: "  " };

test("a blank field is null and a year is a number", () => {
  const payload = recordPayload(RECORD_KINDS.witnesses, values, { creating: true });
  assert.equal(payload.title, "Invented");
  assert.equal(payload.date_from, 96);
  assert.equal(payload.date_to, null);
  assert.equal(payload.author, null);
  assert.equal(payload.witness_type, "external");
});

test("an update sends no type and no code, and a bad year is left for the API to refuse", () => {
  const payload = recordPayload(RECORD_KINDS.witnesses, { ...values, date_from: "early", witness_code: "EW-001" }, { creating: false });
  assert.equal("witness_type" in payload, false);
  assert.equal("witness_code" in payload, false);
  assert.equal(payload.date_from, "early");
});

test("each kind sends its own fields and no witness type", () => {
  const book = recordPayload(RECORD_KINDS.apologetics, { ...values, author: "Ann" }, { creating: true });
  assert.equal(book.author, "Ann");
  assert.equal("witness_type" in book, false);
  const event = recordPayload(RECORD_KINDS["world-events"], { ...values, location: "Rome" }, { creating: true });
  assert.equal(event.location, "Rome");
  assert.equal("author" in event, false);
  assert.equal(event.category, null);
});

test("the identifier is sent only once the field is used", () => {
  assert.deepEqual(identifierChange(false, "isbn", "123"), {});
  assert.deepEqual(identifierChange(true, "isbn", " 123 "), { identifier: { kind: "isbn", value: "123" } });
  assert.deepEqual(identifierChange(true, "isbn", ""), { identifier: { kind: "isbn", value: "" } });
});

test("a witness sends where its original is held, and a button wording even when unset", () => {
  const payload = recordPayload(RECORD_KINDS.witnesses, { ...values, original_url: " https://example.org/ms ", original_holder: "A library" }, { creating: false });
  assert.equal(payload.original_url, "https://example.org/ms");
  assert.equal(payload.original_holder, "A library");
  assert.equal(payload.original_kind, "earliest-copy");
});

test("a position is sent as a number, and zero is kept", () => {
  const event = recordPayload(RECORD_KINDS["world-events"], { ...values, map_lat: "0", map_lng: "-83.5", map_radius_km: "" }, { creating: true });
  assert.deepEqual([event.map_lat, event.map_lng, event.map_radius_km], [0, -83.5, null]);
});
