/**
 * Footer action handlers: Print, Copy Contents, and Copy URL.
 *
 * @module footer
 */

import { showToast } from "./utils/toasts.js";

/**
 * Strip navigation, footer, sidebar, and interactive diagram layers from
 * body text for "Copy Contents".
 *
 * For diagram pages (maps, timeline, arbor), removes tooltips, detail
 * panels, and SVG/canvas layers so the remaining text is the
 * page title, description, and visible labels rather than raw diagram markup.
 *
 * @returns {string} Cleaned body text.
 */
function getStrippedBodyText() {
  try {
    const clone = document.body.cloneNode(true);

    // The diagram zoom controls sit in the footer, so they go with it.
    // Remove nav, footer, sidebar, their toggles/backdrops, and transient
    // overlays (toasts, cookie banner) that live directly in <body>
    clone
      .querySelectorAll(
        [
          "nav",
          "footer",
          ".sidebar",
          ".sidebar__toggle",
          ".sidebar-backdrop",
          ".toast-container",
          ".cookie-consent",
        ].join(","),
      )
      .forEach((el) => el.remove());

    // Remove interactive diagram-only containers so innerText is readable
    clone
      .querySelectorAll(
        [
          ".timeline-tooltip",
          ".timeline-detail-panel",
          ".map-tooltip",
          ".arbor-tooltip",
          ".arbor-edges",
          ".map-pins-layer",
        ].join(","),
      )
      .forEach((el) => el.remove());

    return clone.innerText.trim();
  } catch (err) {
    console.warn(
      "getStrippedBodyText: clone/strip failed, falling back to raw body text",
      err,
    );
    return document.body.innerText.trim();
  }
}

/**
 * Copy text to the clipboard. Shows a toast on success/failure.
 *
 * @param {string} text
 * @param {string} successLabel - Label for the success toast.
 * @returns {Promise<void>}
 */
export async function copyToClipboard(text, successLabel) {
  try {
    await navigator.clipboard.writeText(text);
    showToast(successLabel, "success");
  } catch {
    // Fallback for older browsers
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.select();
    try {
      document.execCommand("copy");
      showToast(successLabel, "success");
    } catch {
      showToast("Failed to copy to clipboard", "error");
    }
    textarea.remove();
  }
}

/**
 * Handler for the "Print" button. A page that loads its list in batches
 * (manuscripts.js) listens for `print:prepare` and passes `waitUntil` the
 * promise of the rest, so the sheet holds every entry of the chosen search.
 * A failed load prints nothing, because part of a list looks like all of it.
 */
async function handlePrint() {
  const pending = [];
  document.dispatchEvent(
    new CustomEvent("print:prepare", {
      detail: { waitUntil: (promise) => pending.push(promise) },
    }),
  );
  try {
    await Promise.all(pending);
  } catch (error) {
    console.warn("footer.js: the page was not ready to print:", error);
    showToast("Could not load the whole list to print", "error");
    return;
  }
  window.print();
}

/**
 * Handler for the "Copy Contents" button. A page whose text is not its body
 * text (diagram-picture.js) listens for `copy:prepare` and passes `supply` the
 * text to copy. Every other page copies its body without nav and footer.
 */
function handleCopyContents() {
  let supplied = null;
  document.dispatchEvent(
    new CustomEvent("copy:prepare", {
      detail: {
        supply: (text) => {
          supplied = text;
        },
      },
    }),
  );
  copyToClipboard(supplied ?? getStrippedBodyText(), "Page contents copied");
}

/**
 * Handler for the "Copy URL" button.
 */
function handleCopyUrl() {
  copyToClipboard(window.location.href, "URL copied");
}

/**
 * Bind footer button handlers.
 * Looks for buttons with `data-action` attribute and binds the appropriate handler.
 *
 * Expected values: `print`, `copy-contents`, `copy-url`.
 */
export function initFooter() {
  const footer = document.querySelector("body > footer");
  if (!footer) return;

  const yearEl = footer.querySelector("#footer-year");
  if (yearEl) yearEl.textContent = new Date().getFullYear();

  const handlers = {
    print: handlePrint,
    "copy-contents": handleCopyContents,
    "copy-url": handleCopyUrl,
  };

  footer.querySelectorAll("[data-action]").forEach((btn) => {
    const action = btn.getAttribute("data-action");
    if (handlers[action]) {
      // footer.css shows the icon alone, so a pointer user gets the name here.
      btn.title = btn.getAttribute("aria-label");
      btn.addEventListener("click", handlers[action]);
    }
  });
}
