// Remakes the committed frontend/collections/rembrandt.pptx after a change to the
// slides in frontend/collections/rembrandt.html made in the code. The server makes
// its own copy on each admin save and deploy (api/services/slide-deck.js).
//
// Run:  node setup/scripts/build-rembrandt-deck.js

const fs = require("node:fs");
const path = require("node:path");
const { buildSlideDeck } = require("../../api/services/slide-deck");

const FOLDER = path.resolve(__dirname, "..", "..", "frontend", "collections");

async function main() {
  const html = fs.readFileSync(path.join(FOLDER, "rembrandt.html"), "utf8");
  fs.writeFileSync(path.join(FOLDER, "rembrandt.pptx"), await buildSlideDeck(html));
}

main();
