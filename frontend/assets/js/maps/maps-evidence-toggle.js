/**
 * Evidence pins on and off.
 *
 * Every pin on a map is an evidence record. The map's own labels are part of
 * the picture, so they stay. Sets `map-pins-off` on <body>, and maps-pins.css
 * hides the pins layer from that class on screen and on paper, so both Print
 * buttons print what the reader sees.
 *
 * @module maps/maps-evidence-toggle
 */

const BODY_CLASS = "map-pins-off";

/**
 * Wire the Evidence button.
 *
 * @param {Object} options
 * @param {HTMLElement} options.button - the toggle in the footer toolbar
 * @param {() => void} options.onChange - runs after each press, so the caller
 *   closes a tooltip whose pin can now be hidden
 * @returns {Function} teardown, which also shows the pins again
 */
export function setupEvidenceToggle({ button, onChange }) {
  const show = (shown) => {
    document.body.classList.toggle(BODY_CLASS, !shown);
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
