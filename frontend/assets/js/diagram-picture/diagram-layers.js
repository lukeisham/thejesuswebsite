/**
 * The layer switch of a data diagram (setup/STYLE_GUIDE/diagrams.md §16.4).
 * A button with `data-layer-toggle` shows or hides the groups of the drawing
 * whose `data-layer` has the same name. The base layer has no button.
 *
 * @module diagram-picture/diagram-layers
 */

/**
 * @param {HTMLElement} tools - holds the buttons
 * @param {SVGSVGElement} svg - the drawing
 * @returns {void}
 */
export function setupLayerSwitch(tools, svg) {
  tools.addEventListener("click", (event) => {
    const button = event.target.closest("[data-layer-toggle]");
    if (!button) return;
    const shown = button.getAttribute("aria-pressed") !== "true";
    button.setAttribute("aria-pressed", String(shown));
    const name = button.getAttribute("data-layer-toggle");
    for (const group of svg.querySelectorAll(`[data-layer="${name}"]`)) {
      // diagram-copy-image.js leaves out what is not displayed.
      if (shown) group.removeAttribute("display");
      else group.setAttribute("display", "none");
    }
  });
}
