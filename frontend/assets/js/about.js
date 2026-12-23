/**
 * About page enhancement: fetches the deploy-time git-stamped Created/Edited
 * dates for the static about.html file (via getAboutDates in api.js) and renders
 * them via the shared renderCreatedEditedLine util also used by the DB-backed
 * detail pages. Also closes the AI declaration definitions on Escape, and wires the tick
 * that shows or hides the AI declaration on record pages.
 *
 * @module about
 */

import { renderCreatedEditedLine } from "./utils/date-format.js";
import { getAboutDates } from "./api.js";
import {
  enableDefinitionDismiss,
  isAiDeclarationHidden,
  setAiDeclarationHidden,
} from "./utils/ai-declaration.js";

function initDeclarationToggle() {
  const tick = document.getElementById("ai-declaration-show");
  if (!tick) {
    console.warn("about.js: no #ai-declaration-show on the page");
    return;
  }
  const sync = () => (tick.checked = !isAiDeclarationHidden());
  sync();
  // Back restores this page with the tick as it was left.
  window.addEventListener("pageshow", sync);
  tick.addEventListener("change", () => setAiDeclarationHidden(!tick.checked));
}

async function init() {
  initDeclarationToggle();
  const list = document.querySelector(".ai-declaration__list");
  if (list) enableDefinitionDismiss(list);
  else console.warn("about.js: no .ai-declaration__list on the page");
  const { data, error } = await getAboutDates();
  if (error) {
    // Missing until the first deploy has run stamp-about-dates (e.g. local
    // dev) — the page must still render normally without the date line.
    console.warn("Could not load about-dates.json:", error);
    return;
  }

  renderCreatedEditedLine(data.created, data.edited);
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", init);
} else {
  init();
}
