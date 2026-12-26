// Apologetic record HTTP routes, mounted at /apologetics by api/server.js over
// routes/record-router.js.

const apologeticModel = require("../models/apologetic.model");
const { createRecordRouter } = require("./record-router");
const { isbnKey } = require("../lib/isbn");

module.exports = createRecordRouter({
  model: apologeticModel,
  path: "/apologetics",
  entity: "apologetic record",
  textFields: [
    "title", "author", "isbn", "date_label", "original_language", "reference", "source_url", "image", "image_alt",
  ],
  fixedFields: ["code"],
  findExtraProblem: (body) => (body.isbn?.trim() && !isbnKey(body.isbn) ? "isbn" : null),
});
