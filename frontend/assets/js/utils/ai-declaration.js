/**
 * The AI declaration bar at the foot of an evidence record, essay, response
 * or blog post, built from the record's ai_uses. about.html holds the same
 * bar as static markup and is the explainer each bar links to, so a changed
 * label or definition goes in both. ai-declaration.css styles both and hides
 * every definition under .is-dismissed.
 *
 * A reader can close the record bars. about.js holds the tick that brings them
 * back, and main.js forgets the choice when a page is reloaded.
 *
 * @module utils/ai-declaration
 */

// Keys match api/lib/ai-uses.js.
const TYPES = [
  {
    key: "brainstorming",
    label: "Brainstorming",
    definition: "AI proposing and exploring possible topics, arguments or outlines before writing begins.",
  },
  {
    key: "search",
    label: "Search",
    definition: "AI searching for, locating and gathering relevant primary and secondary historical sources.",
  },
  {
    key: "analysis",
    label: "Analysis",
    definition: "AI sorting and organising gathered information.",
  },
  {
    key: "generation",
    label: "Generation",
    definition: "AI drafting and composing original prose for publication.",
  },
  {
    key: "spelling",
    label: "Spelling &amp; grammar",
    definition: "AI proofreading written text to identify spelling mistakes and grammatical errors.",
  },
];

// sessionStorage, not a cookie or localStorage: the choice must follow the
// reader from page to page but end with the tab, and is never sent to the server.
const HIDDEN_KEY = "ai-declaration-hidden";

/** @returns {boolean} Whether the reader has closed the record bars. */
export function isAiDeclarationHidden() {
  try {
    return sessionStorage.getItem(HIDDEN_KEY) === "1";
  } catch (error) {
    console.warn("ai-declaration: cannot read sessionStorage", error);
    return false;
  }
}

// The About page's bar has no --closable class, so it always shows.
function showOrHideBars(hidden) {
  for (const bar of document.querySelectorAll(".ai-declaration--closable")) bar.hidden = hidden;
}

/**
 * @param {boolean} hidden - true closes every record bar in this tab.
 * @returns {void}
 */
export function setAiDeclarationHidden(hidden) {
  try {
    if (hidden) sessionStorage.setItem(HIDDEN_KEY, "1");
    else sessionStorage.removeItem(HIDDEN_KEY);
  } catch (error) {
    console.warn("ai-declaration: cannot write sessionStorage", error);
  }
  showOrHideBars(hidden);
}

/**
 * main.js calls this on every page, so that a refresh anywhere brings the
 * bars back.
 *
 * @returns {void}
 */
export function resetAiDeclarationOnReload() {
  if (performance.getEntriesByType("navigation")[0]?.type === "reload") setAiDeclarationHidden(false);
}

// A page restored by Back keeps its old DOM, so the choice is applied again.
const applyStoredChoice = () => showOrHideBars(isAiDeclarationHidden());

// Every value here is a constant above; no record text reaches innerHTML (JS-6).
function itemMarkup({ key, label, definition }, used) {
  const modifier = used ? "" : " ai-declaration__chip--unused";
  return `<li class="ai-declaration__item">
    <span class="ai-declaration__chip${modifier}" tabindex="0" aria-describedby="ai-def-${key}">
      ${label}
    </span>
    <span class="ai-declaration__definition" id="ai-def-${key}" role="tooltip">
      <strong>${used ? "Used" : "Not used"}.</strong> ${definition}
    </span>
  </li>`;
}

/**
 * Lets Escape close a definition without moving the pointer or the focus
 * (WCAG 1.4.13).
 *
 * @param {HTMLElement} list - The bar's .ai-declaration__list, or its
 *   .ai-declaration__heading.
 * @returns {void}
 */
export function enableDefinitionDismiss(list) {
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") list.classList.add("is-dismissed");
  });
  const restore = () => list.classList.remove("is-dismissed");
  list.addEventListener("pointerleave", restore);
  list.addEventListener("focusin", restore);
}

/**
 * @param {HTMLElement} parent - The record's article.
 * @param {string|null|undefined} uses - The record's ai_uses. null shows no
 *   bar; "" shows every type as not used.
 * @param {Node|null} [before] - A child of parent that the bar goes above;
 *   at the end when absent.
 * @returns {void}
 */
export function renderAiDeclaration(parent, uses, before = null) {
  parent.querySelector(".ai-declaration")?.remove();
  if (uses == null) return;

  const used = uses.split(",");
  const bar = document.createElement("div");
  bar.className = "ai-declaration ai-declaration--closable";
  bar.innerHTML = `<div class="ai-declaration__header">
    <div class="ai-declaration__heading">
      <h3 class="ai-declaration__title"><span id="ai-declaration-title" tabindex="0" aria-describedby="ai-def-key">Artificial Intelligence declaration</span></h3>
      <div class="ai-declaration__definition" id="ai-def-key">Solid outline: used. Dashed outline: not used.
        <a href="/about.html#ai-declaration">How AI is used on this page</a></div>
    </div>
    <button type="button" class="ai-declaration__close" aria-label="Hide AI declarations" title="Hide AI declarations">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
    </button>
    </div>
    <ul class="ai-declaration__list" aria-labelledby="ai-declaration-title"></ul>`;
  enableDefinitionDismiss(bar.querySelector(".ai-declaration__heading"));
  const list = bar.querySelector("ul");
  list.innerHTML = TYPES.map((type) => itemMarkup(type, used.includes(type.key))).join("");
  enableDefinitionDismiss(list);
  bar.querySelector("button").addEventListener("click", () => setAiDeclarationHidden(true));
  bar.hidden = isAiDeclarationHidden();
  window.addEventListener("pageshow", applyStoredChoice);
  parent.insertBefore(bar, before);
}
