/**
 * The Created/Edited line of about.html. The dates are stamped at deploy time,
 * because a static page has no record to hold them. site-page.js draws the AI line.
 *
 * @module about
 */

import { renderCreatedEditedLine } from "./utils/date-format.js";
import { getAboutDates } from "./api.js";

async function init() {
  const { data, error } = await getAboutDates();
  if (error) {
    // Missing until the first deploy has run stamp-about-dates (e.g. local
    // dev) — the page must still render normally without the date line.
    console.warn("Could not load about-dates.json:", error);
    return;
  }

  renderCreatedEditedLine(data.created, data.edited);
  // The shared helper puts the line above the footer, at the edge of the page.
  // Here it moves to the AI line of about.html, so both share the text column.
  const foot = document.getElementById("ai-declaration-foot");
  const dateLine = document.querySelector(".created-edited-line");
  if (foot && dateLine) foot.before(dateLine);
  else console.warn("about: cannot move the date line to #ai-declaration-foot");
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", init);
} else {
  init();
}
