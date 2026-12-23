/**
 * About page enhancement: fetches the deploy-time git-stamped Created/Edited
 * dates for the static about.html file (via getAboutDates in api.js) and renders
 * them via the shared renderCreatedEditedLine util also used by the DB-backed
 * detail pages. Also closes the AI declaration definitions on Escape.
 *
 * @module about
 */

import { renderCreatedEditedLine } from "./utils/date-format.js";
import { getAboutDates } from "./api.js";

// A definition opened by hover or focus must close without moving either
// (WCAG 1.4.13). ai-declaration.css hides every definition under .is-dismissed.
function enableDefinitionDismiss() {
  const list = document.querySelector(".ai-declaration__list");
  if (!list) {
    console.warn("about.js: no .ai-declaration__list on the page");
    return;
  }
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") list.classList.add("is-dismissed");
  });
  const restore = () => list.classList.remove("is-dismissed");
  list.addEventListener("pointerleave", restore);
  list.addEventListener("focusin", restore);
}

async function init() {
  enableDefinitionDismiss();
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
