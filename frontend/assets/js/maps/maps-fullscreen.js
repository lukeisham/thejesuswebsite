/**
 * Full-screen view of a map page.
 *
 * Sets `map-fullscreen` on <body>, and maps-fullscreen.css does the layout
 * from that class. It fills the browser window rather than calling the
 * Fullscreen API, which iPhone Safari does not offer for page elements.
 * The view and the zoom limit belong to maps-interactions.js, which hears
 * of each change through `onChange`.
 *
 * @module maps/maps-fullscreen
 */

const BODY_CLASS = "map-fullscreen";

/**
 * Wire the full-screen button and the Escape key.
 *
 * @param {Object} options
 * @param {HTMLElement} options.button - the toggle in the footer toolbar
 * @param {HTMLImageElement} options.image - `#map-image`, for the map's shape
 * @param {(active:boolean) => void} options.onChange - runs once the class is
 *   set or removed, so the caller measures the new layout
 * @returns {Function} teardown, which also leaves full screen
 */
export function setupFullscreen({ button, image, onChange }) {
  let active = false;

  const setAspect = () => {
    const { naturalWidth, naturalHeight } = image;
    if (naturalWidth && naturalHeight) {
      document.body.style.setProperty(
        "--map-aspect",
        String(naturalWidth / naturalHeight),
      );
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

  // The picture loads lazily, so a press can come before it has a shape, and
  // the viewport does not change size when it arrives.
  const onImageLoad = () => {
    setAspect();
    if (active) onChange(true);
  };

  image.addEventListener("load", onImageLoad);
  button.addEventListener("click", toggle);
  // Capture, so it runs first: sidebar_hamburger.js also closes the sidebar
  // on Escape, and the reader would return to a page without it.
  document.addEventListener("keydown", onKeyDown, true);

  return () => {
    image.removeEventListener("load", onImageLoad);
    button.removeEventListener("click", toggle);
    document.removeEventListener("keydown", onKeyDown, true);
    if (active) {
      active = false;
      apply();
    }
  };
}
