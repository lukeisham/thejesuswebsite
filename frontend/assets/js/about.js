/**
 * About page enhancement: fetches the deploy-time git-stamped Created/Edited
 * dates for the static about.html file (via getAboutDates in api.js) and renders
 * them via the shared renderCreatedEditedLine util also used by the DB-backed
 * detail pages.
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
