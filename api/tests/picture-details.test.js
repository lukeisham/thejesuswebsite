const test = require("node:test");
const assert = require("node:assert/strict");
const { cleanDetails, parseDetails, composeCaption, composeCredit } = require("../lib/picture-details");
const pictureModel = require("../models/picture.model");
const { createTestDb } = require("./helpers/db");

const details = {
  description: "The disciples wake Jesus.",
  maker: "A. Painter",
  title: "The Storm",
  date: "1633",
  medium: "Oil on canvas",
  holder: "City Museum",
  photographer: "B. Viewer",
  licence: "CC BY-SA 4.0",
  source_url: "https://example.org/storm",
};

test("the fields build a caption with a marked title and a linked credit", () => {
  assert.equal(composeCaption(details), "A. Painter, *The Storm*, 1633. Oil on canvas. The disciples wake Jesus.");
  assert.equal(
    composeCredit(details),
    "City Museum · Photo: B. Viewer · CC BY-SA 4.0 https://creativecommons.org/licenses/by-sa/4.0/ · Source https://example.org/storm",
  );
});

test("empty or unreadable details give no lines", () => {
  assert.equal(cleanDetails({ maker: "  " }), null);
  assert.equal(composeCaption(null), null);
  assert.equal(parseDetails("{"), null);
});

test("saving details rewrites the caption and credit of the row", () => {
  const db = createTestDb();
  const row = pictureModel.createPicture({ image_path: "/uploads/2026/12/a.jpg", caption: "Old" }, db);
  const saved = pictureModel.updatePicture(row.id, { details: { title: "The Storm" }, caption: "Ignored" }, db);
  assert.equal(saved.caption, "*The Storm*");
  assert.equal(saved.credit, null);
  assert.deepEqual(parseDetails(saved.details), { title: "The Storm" });
});
