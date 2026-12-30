// World event HTTP routes, mounted at /world-events by api/server.js over
// routes/record-router.js.

const worldEventModel = require("../models/world-event.model");
const { createRecordRouter } = require("./record-router");

// The limits of the CHECKs on world_events in database/schema.sql.
const POSITION_LIMITS = { map_lat: [-90, 90], map_lng: [-180, 180], map_radius_km: [0, 5000] };

// The values of the CHECK on world_events.category in database/schema.sql.
const CATEGORIES = ["war", "empire", "religion", "thought", "society"];

function findBadValue(body) {
  const { category } = body;
  if (category !== undefined && category !== null && !CATEGORIES.includes(category)) return "category";
  return Object.keys(POSITION_LIMITS).find((field) => {
    const value = body[field];
    if (value === undefined || value === null) return false;
    const [from, to] = POSITION_LIMITS[field];
    const isNumber = field === "map_radius_km" ? Number.isInteger(value) : Number.isFinite(value);
    return !(isNumber && value >= from && value <= to);
  });
}

module.exports = createRecordRouter({
  model: worldEventModel,
  path: "/world-events",
  entity: "world event",
  textFields: ["title", "location", "date_label", "reference", "source_url", "image", "image_alt", "encyclopedia_url"],
  findExtraProblem: findBadValue,
  fixedFields: ["code"],
});
