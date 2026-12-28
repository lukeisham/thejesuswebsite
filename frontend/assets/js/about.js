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
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", init);
} else {
  init();
}
