/**
 * Draws the AI line of the Home and About pages from the data that
 * api/services/site-page-writer.js puts on #ai-declaration.
 *
 * @module site-page
 */

import { renderAiLine } from "./utils/ai-highlight.js";

function init() {
  const declaration = document.getElementById("ai-declaration");
  if (!declaration) {
    console.warn("site-page: #ai-declaration is missing from the page");
    return;
  }
  // Marks are read from the whole of <main>; the line goes where the holder is.
  renderAiLine(document.getElementById("main-content"), {
    uses: declaration.dataset.aiUses ?? null,
    parts: declaration.dataset.aiParts ?? null,
    before: declaration,
  });
}

init();
