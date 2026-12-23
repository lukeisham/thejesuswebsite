const { test } = require("node:test");
const assert = require("node:assert/strict");
const { sitePayload } = require("../assets/js/admin-sites.js");

test("sitePayload sends blanks as null and number fields as numbers", () => {
  const payload = sitePayload({ title: " Invented ", latitude: "32.5", longitude: "east", evidence_id: "" });
  assert.equal(payload.title, "Invented");
  assert.equal(payload.latitude, 32.5);
  assert.equal(payload.longitude, "east");
  assert.equal(payload.evidence_id, null);
  assert.equal(payload.modern_name, null);
});
