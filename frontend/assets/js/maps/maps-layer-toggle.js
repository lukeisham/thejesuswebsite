/**
 * Map marker layers on and off.
 *
 * A map has two kinds of marker: evidence pins and archaeological sites. Each
 * has a button in the footer toolbar, wired here by maps-interactions.js. The
 * map's own labels are part of the picture, so they stay. A press sets a class
 * on <body>, and maps-pins.css hides that kind of marker from it on screen and
 * on paper, so both Print buttons print what the reader sees.
 *
 * @module maps/maps-layer-toggle
 */

/**
 * Wire one layer button.
 *
 * @param {Object} options
 * @param {HTMLElement} options.button - the toggle in the footer toolbar
 * @param {string} options.hiddenClass - set on <body> while the layer is hidden
 * @param {() => void} options.onChange - runs after each press, so the caller
 *   closes a tooltip whose marker can now be hidden
 * @returns {Function} teardown, which also shows the layer again
 */
export function setupLayerToggle({ button, hiddenClass, onChange }) {
  const show = (shown) => {
    document.body.classList.toggle(hiddenClass, !shown);
    button.setAttribute("aria-pressed", String(shown));
  };

  const onClick = () => {
    show(button.getAttribute("aria-pressed") !== "true");
    onChange();
  };

  button.addEventListener("click", onClick);

  return () => {
    button.removeEventListener("click", onClick);
    show(true);
  };
}
