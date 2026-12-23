const { test } = require("node:test");
const assert = require("node:assert/strict");
const { sitePayload, identifierName } = require("../assets/js/admin-sites.js");

test("sitePayload sends blanks as null and number fields as numbers", () => {
  const payload = sitePayload({ title: " Invented ", latitude: "32.5", longitude: "east", evidence_id: "" });
  assert.equal(payload.title, "Invented");
  assert.equal(payload.latitude, 32.5);
  assert.equal(payload.longitude, "east");
  assert.equal(payload.evidence_id, null);
  assert.equal(payload.modern_name, null);
});

test("identifierName falls back to the id", () => {
  assert.equal(identifierName({ id: 3, iaa_number: "IAA-1" }), "IAA-1");
  assert.equal(identifierName({ id: 3 }), "Identifier 3");
});
