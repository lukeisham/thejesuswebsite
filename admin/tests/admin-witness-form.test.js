const { test } = require("node:test");
const assert = require("node:assert/strict");
const { witnessPayload } = require("../assets/js/admin-witness-form.js");

const values = { title: " Invented ", slug: "invented", witness_type: "external", date_from: "96", date_to: "", author: "  " };

test("a blank field is null and a year is a number", () => {
  const payload = witnessPayload(values, { creating: true });
  assert.equal(payload.title, "Invented");
  assert.equal(payload.date_from, 96);
  assert.equal(payload.date_to, null);
  assert.equal(payload.author, null);
  assert.equal(payload.witness_type, "external");
});

test("an update sends no type and no code, and a bad year is left for the API to refuse", () => {
  const payload = witnessPayload({ ...values, date_from: "early", witness_code: "EW-001" }, { creating: false });
  assert.equal("witness_type" in payload, false);
  assert.equal("witness_code" in payload, false);
  assert.equal(payload.date_from, "early");
});
