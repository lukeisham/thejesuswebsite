/**
 * Where the "Parables" box sits along the time axis.
 *
 * timeline-render.js draws the box on the public page, and the admin editor
 * draws it through `window.AdminTimelineParables`
 * (admin/assets/js/cluster-logic-bridge/timeline-bridge.js), so an admin can see
 * whether a dragged parable dot stays inside it (timeline.md row 24). The height
 * and the top edge are CSS on each page.
 *
 * @module timeline/timeline-parables
 */

/** The first and last period under the box: the Sermon on the Mount to the
 * Tuesday teaching. The parable records are filed in these periods and the ones
 * between. */
export const PARABLES_PERIODS = { first: "GalileeSermonMount", last: "PassionTuesdayTeaching" };

/**
 * @param {string[]} periods - every period key, in timeline order
 * @param {{starts: number[], widths: number[]}} layout - the period layout
 * @returns {{left: number, width: number}} world pixels at scale 1
 */
export function computeParablesBox(periods, layout) {
  const first = periods.indexOf(PARABLES_PERIODS.first);
  const last = periods.indexOf(PARABLES_PERIODS.last);
  const left = layout.starts[first];
  return { left, width: layout.starts[last] + layout.widths[last] - left };
}
