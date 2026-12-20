// Guide test for setup/ARCHITECTURE/save-records.md (row 4: manuscripts writes).
//
// This file does not test behaviour. It reads source files as text and fails
// when code breaks a rule that the guide states. The "is rejected" tests feed
// each check a broken copy.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

const REPO = path.resolve(__dirname, "..", "..");
const GUIDE = "setup/ARCHITECTURE/save-records.md";
const SERVICE = "api/services/record-saves.js";
const MODEL = "api/models/record-save.model.js";

const readMs = (rel) => {
  const full = path.join(REPO, rel);
  return fs.existsSync(full) ? fs.readFileSync(full, "utf8") : "";
};
const lineMs = (text, needle) => {
  const at = text.indexOf(needle);
  return at === -1 ? "not found" : text.slice(0, at).split("\n").length;
};
const msgMs = (file, text, needle) =>
  `${file}:${lineMs(text, needle)} lacks "${needle}". Rule: ${GUIDE}, row 4.`;

/** Manuscripts is a recorded content type, and its type reads the identifiers table. */
const manuscriptsRecorded = (service, model) =>
  /CONTENT_TYPES[\s\S]*?"manuscripts"/.test(service) &&
  /(?:^|\s)manuscripts\s*:|"manuscripts"\s*:/.test(model) &&
  /manuscripts[\s\S]{0,200}identifiers t/.test(model);

describe(`${GUIDE} row 4: manuscripts writes`, () => {
  test("manuscripts is in the record-saves content types and type entries", () => {
    const service = readMs(SERVICE);
    const model = readMs(MODEL);
    assert.ok(manuscriptsRecorded(service, model), msgMs(SERVICE, service, '"manuscripts"'));
    assert.ok(manuscriptsRecorded(service, model), msgMs(MODEL, model, "manuscripts"));
  });

  test("a service or model without the manuscripts type is rejected", () => {
    const service = readMs(SERVICE);
    const model = readMs(MODEL);
    assert.ok(!manuscriptsRecorded(service.replaceAll('"manuscripts"', '"manual-list"'), model));
    assert.ok(!manuscriptsRecorded(service, model.replace(/manuscripts\s*:/, "manualList:")));
  });
});
