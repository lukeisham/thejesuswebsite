// World event HTTP routes, mounted at /world-events by api/server.js over
// routes/record-router.js.

const worldEventModel = require("../models/world-event.model");
const { createRecordRouter } = require("./record-router");

module.exports = createRecordRouter({
  model: worldEventModel,
  path: "/world-events",
  entity: "world event",
  textFields: ["title", "location", "date_label", "reference", "source_url", "image", "image_alt"],
  fixedFields: ["code"],
});
