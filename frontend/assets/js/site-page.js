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
  // About has a second place, above the date line. Its first place is hidden
  // when the writer found no AI paragraph to put it under.
  const foot = document.getElementById("ai-declaration-foot");
  const places = [declaration.hidden ? null : declaration, foot].filter(Boolean);
  // Marks are read from the whole of <main>; each line goes where its holder is.
  renderAiLine(document.getElementById("main-content"), {
    uses: declaration.dataset.aiUses ?? null,
    parts: declaration.dataset.aiParts ?? null,
    before: places[0] ?? declaration,
    alsoBefore: places[1] ?? null,
  });
}

init();
