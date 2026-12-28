/**
 * Print as a snapshot (setup/ARCHITECTURE/mmdd-viewer.md row 3). Paper is narrower than most screens,
 * and a narrower box would draw a different view. So the box keeps its screen
 * size and is scaled whole, by --mmdd-print-scale in css/pages/mmdd.css.
 *
 * Runs on beforeprint, so the footer button, the menu and the keys all work.
 *
 * @module mmdd/viewer/mmdd-print
 */

/** The printable width of an A4 or Letter page, CSS pixels. */
const PAPER_WIDTH = 680;

/**
 * @param {Object} options
 * @param {HTMLElement} options.box
 * @param {{freeze: (value: boolean) => void}} options.stage
 * @param {Window} [options.win]
 * @returns {void}
 */
export function mountPrintSnapshot({ box, stage, win = window }) {
  win.addEventListener("beforeprint", () => {
    const { clientWidth, clientHeight } = box;
    box.style.width = `${clientWidth}px`;
    box.style.height = `${clientHeight}px`;
    box.style.setProperty("--mmdd-print-scale", String(Math.min(1, PAPER_WIDTH / clientWidth)));
    stage.freeze(true);
  });
  win.addEventListener("afterprint", () => {
    box.style.width = "";
    box.style.height = "";
    box.style.removeProperty("--mmdd-print-scale");
    stage.freeze(false);
  });
}
