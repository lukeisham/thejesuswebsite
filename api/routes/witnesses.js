// Witness HTTP routes, mounted at /witnesses by api/server.js over
// routes/record-router.js.

const witnessModel = require("../models/witness.model");
const { createRecordRouter } = require("./record-router");

module.exports = createRecordRouter({
  model: witnessModel,
  path: "/witnesses",
  entity: "witness",
  textFields: [
    "title", "author", "date_label", "original_language", "reference", "source_url", "image", "image_alt",
  ],
  fixedFields: ["witness_type", "witness_code"],
  createRequired: ["witness_type"],
  // Runs on every body, so an absent type passes: create requires it above.
  findExtraProblem: (body) =>
    body.witness_type !== undefined && !Object.hasOwn(witnessModel.CODE_PREFIXES, body.witness_type)
      ? "witness_type"
      : null,
});
