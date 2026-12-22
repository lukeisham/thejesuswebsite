/**
 * Shows the ESV text of an esv.org verse link in one tooltip after a reader
 * hovers for 300 ms or moves keyboard focus to the link. The passage is
 * fetched only when asked for, once for each reference for the page's life.
 * Guide: setup/ARCHITECTURE/esv-api.md.
 *
 * @module utils/esv-verse-tooltip
 */

import { getEsvPassage } from "../api.js";
import { ESV_ORIGIN } from "./verse-links.js";
import { showEsvUnreachable } from "./esv-link-guard.js";

const HOVER_DELAY_MS = 300;
const HIDE_DELAY_MS = 100;
const TOOLTIP_ID = "verse-tooltip";

let tooltip = null;
let activeLink = null;
let hoverTimer = null;
let hideTimer = null;
let hoverLink = null;
let focusedLink = null;
let pointerOnTooltip = false;
let requestToken = 0;
let lastPointerType = "";

// One promise per reference for the page's life, so two quick hovers share one
// upstream call. A failure removes the entry, so the next hover can retry.
const passageCache = new Map();

function referenceFromLink(link) {
  const href = link.href || link.getAttribute?.("href") || "";
  try {
    const address = new URL(href, document.baseURI);
    if (address.origin !== new URL(ESV_ORIGIN).origin) return "";
    return decodeURIComponent(address.pathname)
      .replace(/\+/g, " ")
      .replace(/^\/+|\/+$/g, "")
      .trim();
  } catch {
    return "";
  }
}

function esvLinkFromEvent(event) {
  const link = event.target?.closest?.("a[href]");
  return link && referenceFromLink(link) ? link : null;
}

function getTooltip() {
  if (tooltip) return tooltip;
  tooltip = document.createElement("div");
  tooltip.id = TOOLTIP_ID;
  tooltip.className = "verse-tooltip";
  tooltip.setAttribute("role", "tooltip");
  tooltip.hidden = true;
  tooltip.addEventListener("pointerenter", () => {
    pointerOnTooltip = true;
    clearHideTimer();
  });
  tooltip.addEventListener("pointerleave", () => {
    pointerOnTooltip = false;
    maybeHide();
  });
  document.body.appendChild(tooltip);
  return tooltip;
}

function clearHoverTimer() {
  if (hoverTimer !== null) {
    clearTimeout(hoverTimer);
    hoverTimer = null;
  }
}

function clearHideTimer() {
  if (hideTimer !== null) {
    clearTimeout(hideTimer);
    hideTimer = null;
  }
}

function hideTooltip() {
  clearHoverTimer();
  clearHideTimer();
  requestToken += 1;
  if (activeLink) activeLink.removeAttribute?.("aria-describedby");
  activeLink = null;
  if (tooltip) tooltip.hidden = true;
}

function maybeHide() {
  if (hoverLink || pointerOnTooltip || focusedLink) return;
  clearHideTimer();
  hideTimer = setTimeout(() => {
    hideTimer = null;
    if (!hoverLink && !pointerOnTooltip && !focusedLink) hideTooltip();
  }, HIDE_DELAY_MS);
}

function placeTooltip(link) {
  if (!link.getBoundingClientRect || !tooltip || !window.innerWidth) return;
  const linkRect = link.getBoundingClientRect();
  const tipRect = tooltip.getBoundingClientRect();
  const edge = 8;
  let top = linkRect.top - tipRect.height - edge;
  // A link near the top of the window has no room above it.
  if (top < edge) top = linkRect.bottom + edge;
  let left = linkRect.left;
  if (left + tipRect.width > window.innerWidth - edge) {
    left = window.innerWidth - tipRect.width - edge;
  }
  tooltip.style.left = `${Math.max(edge, left)}px`;
  tooltip.style.top = `${Math.max(edge, top)}px`;
}

function showTooltip(link, text) {
  const tip = getTooltip();
  if (activeLink && activeLink !== link) {
    activeLink.removeAttribute?.("aria-describedby");
  }
  activeLink = link;
  tip.textContent = `${text.replace(/\s+/g, " ").trim()} (ESV)`;
  tip.hidden = false;
  link.setAttribute("aria-describedby", TOOLTIP_ID);
  placeTooltip(link);
}

function passageText(reference) {
  const cached = passageCache.get(reference);
  if (cached) return cached;
  const request = getEsvPassage(reference).then(({ data, error }) => {
    if (error || typeof data?.text !== "string" || !data.text.trim()) {
      passageCache.delete(reference);
      throw new Error(error || "The ESV reply held no text.");
    }
    return data.text;
  });
  passageCache.set(reference, request);
  return request;
}

async function showForLink(link) {
  const reference = referenceFromLink(link);
  if (!reference) return;
  if (activeLink !== link) hideTooltip();
  activeLink = link;
  const token = (requestToken += 1);
  clearHideTimer();

  if (navigator.onLine === false) {
    showEsvUnreachable();
    return;
  }

  let text;
  try {
    text = await passageText(reference);
  } catch (error) {
    console.warn("esv-verse-tooltip: no ESV text for", reference, error);
    if (token === requestToken) showEsvUnreachable();
    return;
  }
  if (token !== requestToken || link !== activeLink) return;
  showTooltip(link, text);
}

function onPointerOver(event) {
  if (event.pointerType === "touch") return;
  const link = esvLinkFromEvent(event);
  if (!link || link === hoverLink) return;
  if (activeLink && activeLink !== link) hideTooltip();
  hoverLink = link;
  clearHoverTimer();
  clearHideTimer();
  hoverTimer = setTimeout(() => {
    hoverTimer = null;
    showForLink(link);
  }, HOVER_DELAY_MS);
}

function onPointerOut(event) {
  const link = esvLinkFromEvent(event);
  if (!link || link !== hoverLink) return;
  if (link.contains?.(event.relatedTarget)) return;
  if (tooltip?.contains?.(event.relatedTarget)) return;
  hoverLink = null;
  clearHoverTimer();
  maybeHide();
}

function onPointerDown(event) {
  lastPointerType = event.pointerType || "";
}

function onFocusIn(event) {
  const link = esvLinkFromEvent(event);
  if (!link || lastPointerType === "touch") return;
  focusedLink = link;
  clearHoverTimer();
  showForLink(link);
}

function onFocusOut(event) {
  const link = esvLinkFromEvent(event);
  if (!link || link !== focusedLink) return;
  focusedLink = null;
  maybeHide();
}

function onKeyDown(event) {
  lastPointerType = "";
  if (event.key === "Escape") hideTooltip();
}

/**
 * Attach the pointer, focus and Escape listeners to the document. `main.js`
 * calls this once per page; the listeners are on the document so links built
 * later, such as an evidence record's verse links, need no wiring.
 *
 * @returns {void}
 */
export function initEsvVerseTooltip() {
  document.addEventListener("pointerdown", onPointerDown);
  document.addEventListener("pointerover", onPointerOver);
  document.addEventListener("pointerout", onPointerOut);
  document.addEventListener("focusin", onFocusIn);
  document.addEventListener("focusout", onFocusOut);
  document.addEventListener("keydown", onKeyDown);
}
