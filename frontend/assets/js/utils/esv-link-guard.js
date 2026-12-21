/**
 * Tells a reader when esv.org cannot be reached after they click a verse
 * link. Online, the link opens natively and a probe runs beside it, because
 * browsers block a new tab opened after an await. Offline, the click is
 * cancelled and the reader is told. Guide: setup/ARCHITECTURE/esv-api.md.
 *
 * @module utils/esv-link-guard
 */

import { probeEsvOrigin } from "../api.js";
import { ESV_ORIGIN } from "./verse-links.js";
import { showToast } from "./toasts.js";

const UNREACHABLE_MESSAGE =
  "ESV.org could not be reached. Check your connection and try again.";

/**
 * Show the unreachable toast, unless the same toast is already visible.
 * `esv-verse-tooltip.js` calls this too, so a failed probe and a failed hover
 * fetch show one toast instead of two.
 *
 * @returns {void}
 */
export function showEsvUnreachable() {
  const messages = document.querySelectorAll(".toast__message");
  for (const message of messages) {
    if (message.textContent === UNREACHABLE_MESSAGE) return;
  }
  showToast(UNREACHABLE_MESSAGE, "error", { duration: 0 });
}

function esvLinkFromEvent(event) {
  const link = event.target?.closest?.("a[href]");
  if (!link) return null;
  const href = link.href || link.getAttribute?.("href") || "";
  try {
    return new URL(href, document.baseURI).origin === new URL(ESV_ORIGIN).origin
      ? link
      : null;
  } catch {
    return null;
  }
}

function onClick(event) {
  const link = esvLinkFromEvent(event);
  if (!link) return;
  if (navigator.onLine === false) {
    event.preventDefault();
    showEsvUnreachable();
    return;
  }
  probeEsvOrigin(ESV_ORIGIN).then((reached) => {
    if (!reached) showEsvUnreachable();
  });
}

/**
 * Attach the one capture-phase click listener to the document. The capture
 * phase runs before a link handler that might stop the click, so `main.js`
 * calls this once per page.
 *
 * @returns {void}
 */
export function initEsvLinkGuard() {
  document.addEventListener("click", onClick, true);
}
