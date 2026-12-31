/**
 * Full-screen view of a diagram picture page.
 *
 * Sets `diagram-fullscreen` on <body>, and diagram-picture-fullscreen.css does
 * the layout from that class. It fills the browser window rather than calling
 * the Fullscreen API, which iPhone Safari does not offer for page elements;
 * the map pages work the same way (maps/maps-fullscreen.js). The view belongs
 * to diagram-picture.js, which hears of each change through `onChange`.
 *
 * @module diagram-picture/diagram-picture-fullscreen
 */

const BODY_CLASS = "diagram-fullscreen";

/**
 * Wire the full-screen button and the Escape key.
 *
 * @param {Object} options
 * @param {HTMLElement} options.button - the toggle in the footer toolbar
 * @param {HTMLImageElement|SVGSVGElement} options.image - the diagram picture, for its shape
 * @param {(active:boolean) => void} options.onChange - runs once the class is
 *   set or removed, so the caller measures the new layout
 * @returns {void}
 */
export function setupDiagramFullscreen({ button, image, onChange }) {
  let active = false;

  const setAspect = () => {
    // An inline drawing has a viewBox and no natural size.
    const box = image.viewBox?.baseVal;
    const width = box ? box.width : image.naturalWidth;
    const height = box ? box.height : image.naturalHeight;
    if (width && height) {
      document.body.style.setProperty("--diagram-aspect", String(width / height));
    }
  };

  const apply = () => {
    setAspect();
    document.body.classList.toggle(BODY_CLASS, active);
    button.setAttribute("aria-pressed", String(active));
    onChange(active);
  };

  const toggle = () => {
    // Set at the press: the transition runs `apply` later, and a second press
    // before then must still reverse the first.
    active = !active;
    const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (!still && document.startViewTransition) {
      document.startViewTransition(apply);
    } else {
      apply();
    }
  };

  const onKeyDown = (event) => {
    if (event.key !== "Escape" || !active) return;
    event.preventDefault();
    event.stopPropagation();
    toggle();
  };

  image.addEventListener("load", setAspect);
  setAspect();
  button.addEventListener("click", toggle);
  // Capture, so it runs first: sidebar_hamburger.js also closes the sidebar
  // on Escape, and the reader would return to a page without it.
  document.addEventListener("keydown", onKeyDown, true);
}
