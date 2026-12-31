/**
 * Labels of a data diagram. An element with `data-key` takes its words from the
 * key item with the same `data-key` in the page's text, so each fact is written
 * once. diagram-parts.js writes saved words into that item. The label opens on hover, focus and tap, and Escape closes it.
 *
 * diagram-picture.js calls this before the full-screen set-up, so that the first
 * Escape closes an open label and does not also leave full screen.
 *
 * @module diagram-picture/diagram-tooltip
 */

/**
 * @param {SVGSVGElement} svg - the drawing
 * @param {HTMLElement} key - the key section
 * @returns {void}
 */
export function setupDiagramLabels(svg, key) {
  // Read at each use: diagram-parts.js changes and adds key items after this.
  const wordsFor = (name) =>
    [...key.querySelectorAll("[data-key]")]
      .find((item) => item.getAttribute("data-key") === name)
      ?.textContent.replace(/\s+/g, " ").trim();

  const label = document.createElement("div");
  label.className = "diagram-label";
  label.hidden = true;
  document.body.append(label);

  for (const element of svg.querySelectorAll("[data-key]")) {
    const text = wordsFor(element.getAttribute("data-key"));
    if (text) element.setAttribute("aria-label", text);
    else console.warn("diagram-tooltip: no key item for", element.getAttribute("data-key"));
  }

  const hide = () => {
    label.hidden = true;
  };
  const show = (event) => {
    const element = event.target.closest?.("[data-key]");
    const text = element && wordsFor(element.getAttribute("data-key"));
    if (!text) return;
    label.textContent = text;
    label.hidden = false;
    const box = element.getBoundingClientRect();
    const left = Math.max(8, Math.min(box.left, window.innerWidth - label.offsetWidth - 8));
    const above = box.top - label.offsetHeight - 8;
    label.style.left = `${left}px`;
    label.style.top = `${above >= 8 ? above : box.bottom + 8}px`;
  };

  for (const type of ["pointerover", "focusin", "click"]) svg.addEventListener(type, show);
  svg.addEventListener("pointerout", (event) => {
    if (!event.target.closest("[data-key]")?.contains(event.relatedTarget)) hide();
  });
  svg.addEventListener("focusout", hide);
  // A wheel or drag moves the drawing from under the label.
  svg.addEventListener("wheel", hide, { passive: true });
  window.addEventListener("scroll", hide, { passive: true });
  document.addEventListener(
    "keydown",
    (event) => {
      if (event.key !== "Escape" || label.hidden) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      hide();
    },
    true,
  );
}
