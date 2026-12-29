// Keeps frontend/collections/<slug>.pptx in step with its slide show: a published
// show made only of picture slides has the file, and every other slug does not.
// services/page-sync.js calls it after a collection save, and
// scripts/regenerate-pages.js after a deploy. collection-detail.js on the public
// page offers the download under the same rule, so change both together.

const fs = require("node:fs");
const path = require("node:path");
const collectionModel = require("../models/collection.model");
const { safeWriteFile } = require("../lib/io-guard");
const slideDeck = require("./slide-deck");
const edgePurge = require("./edge-purge");

const FOLDER = path.resolve(__dirname, "..", "..", "frontend", "collections");
const BASE_URL = "https://thejesuswebsite.org";

const hasDeck = (collection) =>
  collection?.kind === "slideshow" &&
  collection.items.length > 0 &&
  collection.items.every((item) => item.kind === "slide");

/**
 * Write or remove the file of one slug.
 *
 * @param {string} slug
 * @param {string} [folder] - For tests.
 * @returns {Promise<{ ok: boolean, error?: string }>}
 */
async function writeCollectionDeck(slug, folder = FOLDER) {
  try {
    // The slug names a file, so it must not leave the folder.
    if (path.basename(slug) !== slug) return { ok: false, error: `bad slug ${slug}` };
    const file = path.join(folder, `${slug}.pptx`);
    const collection = collectionModel.getBySlug(slug);
    if (hasDeck(collection)) {
      const written = safeWriteFile(file, await slideDeck.buildSlideDeck({ title: collection.title, slides: collection.items }));
      if (!written.ok) return { ok: false, error: `${file}: ${written.code}` };
    } else if (fs.existsSync(file)) {
      fs.unlinkSync(file);
    } else {
      return { ok: true };
    }
    // Not awaited: nothing waits for Cloudflare.
    edgePurge.purgePages([`${BASE_URL}/collections/${slug}.pptx`]);
    return { ok: true };
  } catch (error) {
    return { ok: false, error: error.message };
  }
}

module.exports = { writeCollectionDeck };
