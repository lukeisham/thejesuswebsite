/**
 * The AI declaration bar at the foot of an evidence record, essay, response
 * or blog post, built from the record's ai_uses. about.html holds the same
 * bar as static markup and is the explainer each bar links to, so a changed
 * label, icon or definition goes in both. ai-declaration.css styles both and
 * hides every definition under .is-dismissed.
 *
 * @module utils/ai-declaration
 */

// Keys match api/lib/ai-uses.js.
const TYPES = [
  {
    key: "brainstorming",
    label: "Brainstorming",
    icon: '<path d="M9 18h6M10 21h4M9 15c0-2-3-3-3-7a6 6 0 0 1 12 0c0 4-3 5-3 7z" />',
    definition: "AI proposing and exploring possible topics, arguments or outlines before writing begins.",
  },
  {
    key: "search",
    label: "Search",
    icon: '<use href="/assets/images/feather-sprite.svg#icon-search"></use>',
    definition: "AI searching for, locating and gathering relevant primary and secondary historical sources.",
  },
  {
    key: "analysis",
    label: "Analysis",
    icon: '<path d="M4 4v16h16M9 16v-5M13 16V7M17 16v-8" />',
    definition: "AI sorting and organising gathered information.",
  },
  {
    key: "generation",
    label: "Generation",
    icon: '<path d="m4 20 1-5L16 4l4 4L9 19zM14 6l4 4M5 3v5M2.5 5.5h5" />',
    definition: "AI drafting and composing original prose for publication.",
  },
  {
    key: "spelling",
    label: "Spelling &amp; grammar",
    icon: '<path d="M3 15 8 4l5 11M5 11h6M12 18l3 3 6-7" />',
    definition: "AI proofreading written text to identify spelling mistakes and grammatical errors.",
  },
];

// Every value here is a constant above; no record text reaches innerHTML (JS-6).
function itemMarkup({ key, label, icon, definition }, used) {
  const modifier = used ? "" : " ai-declaration__chip--unused";
  return `<li class="ai-declaration__item">
    <span class="ai-declaration__chip${modifier}" tabindex="0" aria-describedby="ai-def-${key}">
      <svg viewBox="0 0 24 24" aria-hidden="true">${icon}</svg>${label}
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
 * @param {"mini"|null} [size] - evidence-detail.js sends "mini" for the
 *   smallest bar.
 * @returns {void}
 */
export function renderAiDeclaration(parent, uses, before = null, size = null) {
  parent.querySelector(".ai-declaration")?.remove();
  if (uses == null) return;

  const used = uses.split(",");
  const bar = document.createElement("div");
  bar.className = "ai-declaration ai-declaration--compact";
  if (size === "mini") bar.classList.add("ai-declaration--mini");
  bar.innerHTML = `<div class="ai-declaration__heading">
      <h3 class="ai-declaration__title"><span id="ai-declaration-title" tabindex="0" aria-describedby="ai-def-key">Artificial Intelligence declaration</span></h3>
      <div class="ai-declaration__definition" id="ai-def-key">Solid outline: used. Dashed outline: not used.
        <a href="/about.html#ai-declaration">How AI is used on this page</a></div>
    </div>
    <ul class="ai-declaration__list" aria-labelledby="ai-declaration-title"></ul>`;
  enableDefinitionDismiss(bar.querySelector(".ai-declaration__heading"));
  const list = bar.querySelector("ul");
  list.innerHTML = TYPES.map((type) => itemMarkup(type, used.includes(type.key))).join("");
  enableDefinitionDismiss(list);
  parent.insertBefore(bar, before);
}
