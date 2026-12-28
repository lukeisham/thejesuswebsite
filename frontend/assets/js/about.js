/**
 * The two parts of about.html that it shares with the record pages: the AI line
 * and the Created/Edited line. The dates are stamped at deploy time, because a
 * static page has no record to hold them.
 *
 * @module about
 */

import { renderAiLine } from "./utils/ai-highlight.js";
import { renderCreatedEditedLine } from "./utils/date-format.js";
import { getAboutDates } from "./api.js";

// A public claim about how the site is made. It must agree with the "AI
// assistance" paragraph in about.html, so change both together.
const SITE_AI_USES = "search,analysis,spelling";

async function init() {
  const declaration = document.getElementById("ai-declaration");
  if (declaration) renderAiLine(declaration, { uses: SITE_AI_USES });
  else console.warn("about: #ai-declaration is missing from about.html");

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
