/**
 * Flies the view to a record. It moves two things together: the pan and zoom
 * view, through mountPanZoom's setView, and the focus depth, which the stage
 * holds.
 *
 * @module mmdd/scene/mmdd-camera
 */

const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

/**
 * @param {Object} options
 * @param {() => {x: number, y: number, scale: number}} options.getView
 * @param {(view: {x: number, y: number, scale: number}) => void} options.setView
 * @param {() => {width: number, height: number}} options.getSize
 * @param {() => number} options.getFocus
 * @param {(focus: number) => void} options.setFocus
 * @param {() => boolean} options.isStill - True under reduced motion.
 * @param {number} [options.duration] - Milliseconds.
 * @param {(callback: (time: number) => void) => number} [options.frame]
 * @returns {{flyTo: Function, stop: Function}}
 */
export function createCamera({
  getView,
  setView,
  getSize,
  getFocus,
  setFocus,
  isStill,
  duration = 900,
  frame = (callback) => requestAnimationFrame(callback),
}) {
  /** Each flight takes a number, so that a newer one ends the older. */
  let flight = 0;

  /**
   * Put a world point in the middle of the box.
   *
   * @param {{x: number, y: number, z: number}} point
   * @returns {Promise<boolean>} False when another flight took over.
   */
  function flyTo(point) {
    const mine = ++flight;
    const size = getSize();
    const from = { ...getView(), focus: getFocus() };
    const to = {
      x: size.width / 2 - point.x * from.scale,
      y: size.height / 2 - point.y * from.scale,
      focus: point.z,
    };
    const step = (t) => {
      setFocus(from.focus + (to.focus - from.focus) * t);
      setView({ x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t, scale: from.scale });
    };
    if (isStill()) {
      step(1);
      return Promise.resolve(true);
    }
    return new Promise((resolve) => {
      let started = null;
      const tick = (time) => {
        if (mine !== flight) return resolve(false);
        started ??= time;
        const t = Math.min(1, (time - started) / duration);
        step(ease(t));
        if (t < 1) frame(tick);
        else resolve(true);
        return undefined;
      };
      frame(tick);
    });
  }

  return { flyTo, stop: () => (flight += 1) };
}
